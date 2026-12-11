const READ_ONLY_ERROR = Object.freeze({
  message: "Preview mode is read-only. This action is disabled and no database changes were made.",
  code: "PORTAL_PREVIEW_READ_ONLY"
});

const WRITE_METHODS = new Set(["insert", "upsert", "update", "delete"]);
const STORAGE_WRITE_METHODS = new Set([
  "upload", "update", "remove", "move", "copy", "createSignedUploadUrl"
]);

function blockedResult() {
  return { data: null, error: { ...READ_ONLY_ERROR } };
}

function blockedBuilder() {
  const result = blockedResult();
  let proxy;
  const target = {
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
    catch(reject) {
      return Promise.resolve(result).catch(reject);
    },
    finally(callback) {
      return Promise.resolve(result).finally(callback);
    }
  };
  proxy = new Proxy(target, {
    get(object, property, receiver) {
      if (Reflect.has(object, property)) return Reflect.get(object, property, receiver);
      if (property === "data" || property === "error") return result[property];
      return () => proxy;
    }
  });
  return proxy;
}

function protectQueryBuilder(builder) {
  return new Proxy(builder, {
    get(target, property, receiver) {
      if (WRITE_METHODS.has(property)) return () => blockedBuilder();
      const value = Reflect.get(target, property, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}

function protectStorage(storage) {
  return new Proxy(storage, {
    get(target, property, receiver) {
      if (property !== "from") {
        const value = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      }
      return (...args) => {
        const bucket = target.from(...args);
        return new Proxy(bucket, {
          get(bucketTarget, bucketProperty, bucketReceiver) {
            if (STORAGE_WRITE_METHODS.has(bucketProperty)) return () => blockedBuilder();
            const value = Reflect.get(bucketTarget, bucketProperty, bucketReceiver);
            return typeof value === "function" ? value.bind(bucketTarget) : value;
          }
        });
      };
    }
  });
}

/**
 * Adds a client-side safety barrier for preview deployments.
 * Read RPCs and SELECT queries remain available; all table, RPC and storage
 * mutation methods fail closed before any request is sent to Supabase.
 */
export function createPreviewSafeClient(client, enabled = false) {
  if (!client || !enabled) return client;

  return new Proxy(client, {
    get(target, property, receiver) {
      if (property === "rpc") {
        return (name, ...args) => {
          if (typeof name === "string" && name.startsWith("get_")) {
            return target.rpc.call(target, name, ...args);
          }
          return blockedBuilder();
        };
      }
      if (property === "from") {
        return (...args) => protectQueryBuilder(target.from(...args));
      }
      if (property === "storage") {
        return protectStorage(target.storage);
      }
      const value = Reflect.get(target, property, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}

export const PREVIEW_READ_ONLY_ERROR_CODE = READ_ONLY_ERROR.code;
