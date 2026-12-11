-- Preserve the established 0.50 MT / whole-MT packer quantity convention.
-- Historical actual uploads through 03-Dec-2026 are intentionally untouched.
-- Dispatch-derived dates are rounded only when BOTH bagged grade dispatch totals
-- are exact multiples of 0.50 MT. In that case each grade is apportioned in
-- 0.50 MT units and the final eligible packer receives the exact grade residue.
-- If either grade total is not a 0.50 MT multiple, retain the existing exact
-- dispatch allocation rather than fabricate or lose dispatch quantity.
--
-- Packer priority remains:
--   P1: OPC only
--   P3: PPC first, then remaining OPC
--   P2: remaining OPC, then remaining PPC
-- Bulk remains exact dispatch quantity.

do $migration$
declare
  v_stoppage text := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);
  v_performance text := pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure);
  v_old text;
  v_new text;
begin
  -- Daily stoppage / production allocation.
  v_old := 'least(opc_bagged_mt,p1_capacity_mt) as p1_opc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(opc_bagged_mt*2)/2,round(least(opc_bagged_mt,p1_capacity_mt)*2)/2) else least(opc_bagged_mt,p1_capacity_mt) end as p1_opc_mt';
  if position(v_old in v_stoppage)=0 then raise exception 'Packer rounding migration: P1 stoppage allocation anchor not found'; end if;
  v_stoppage := replace(v_stoppage,v_old,v_new);

  v_old := 'least(ppc_bagged_mt,p3_capacity_mt) as p3_ppc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(ppc_bagged_mt*2)/2,round(least(ppc_bagged_mt,p3_capacity_mt)*2)/2) else least(ppc_bagged_mt,p3_capacity_mt) end as p3_ppc_mt';
  if position(v_old in v_stoppage)=0 then raise exception 'Packer rounding migration: P3 PPC stoppage allocation anchor not found'; end if;
  v_stoppage := replace(v_stoppage,v_old,v_new);

  v_old := 'least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_capacity_mt-p3_ppc_mt,0)) as p3_opc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then floor(least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_capacity_mt-p3_ppc_mt,0))*2)/2 else least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_capacity_mt-p3_ppc_mt,0)) end as p3_opc_mt';
  if position(v_old in v_stoppage)=0 then raise exception 'Packer rounding migration: P3 OPC stoppage allocation anchor not found'; end if;
  v_stoppage := replace(v_stoppage,v_old,v_new);

  v_old := 'least(greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),p2_capacity_mt) as p2_opc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0) else least(greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),p2_capacity_mt) end as p2_opc_mt';
  if position(v_old in v_stoppage)=0 then raise exception 'Packer rounding migration: P2 OPC stoppage allocation anchor not found'; end if;
  v_stoppage := replace(v_stoppage,v_old,v_new);

  v_old := 'least(greatest(ppc_bagged_mt-p3_ppc_mt,0),greatest(p2_capacity_mt-p2_opc_mt,0)) as p2_ppc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(ppc_bagged_mt-p3_ppc_mt,0) else least(greatest(ppc_bagged_mt-p3_ppc_mt,0),greatest(p2_capacity_mt-p2_opc_mt,0)) end as p2_ppc_mt';
  if position(v_old in v_stoppage)=0 then raise exception 'Packer rounding migration: P2 PPC stoppage allocation anchor not found'; end if;
  v_stoppage := replace(v_stoppage,v_old,v_new);

  execute v_stoppage;

  -- Performance report must use the same half-tonne grade allocations as the
  -- daily stoppage report, while keeping historical uploaded actuals intact.
  v_old := 'least(opc_bagged_mt,p1_total_mt) as p1_opc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(opc_bagged_mt*2)/2,round(least(opc_bagged_mt,p1_total_mt)*2)/2) else least(opc_bagged_mt,p1_total_mt) end as p1_opc_mt';
  if position(v_old in v_performance)=0 then raise exception 'Packer rounding migration: P1 performance allocation anchor not found'; end if;
  v_performance := replace(v_performance,v_old,v_new);

  v_old := 'least(ppc_bagged_mt,p3_total_mt) as p3_ppc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(ppc_bagged_mt*2)/2,round(least(ppc_bagged_mt,p3_total_mt)*2)/2) else least(ppc_bagged_mt,p3_total_mt) end as p3_ppc_mt';
  if position(v_old in v_performance)=0 then raise exception 'Packer rounding migration: P3 PPC performance allocation anchor not found'; end if;
  v_performance := replace(v_performance,v_old,v_new);

  v_old := 'least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_total_mt-p3_ppc_mt,0)) as p3_opc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then floor(least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_total_mt-p3_ppc_mt,0))*2)/2 else least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_total_mt-p3_ppc_mt,0)) end as p3_opc_mt';
  if position(v_old in v_performance)=0 then raise exception 'Packer rounding migration: P3 OPC performance allocation anchor not found'; end if;
  v_performance := replace(v_performance,v_old,v_new);

  v_old := 'least(greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),p2_total_mt) as p2_opc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0) else least(greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),p2_total_mt) end as p2_opc_mt';
  if position(v_old in v_performance)=0 then raise exception 'Packer rounding migration: P2 OPC performance allocation anchor not found'; end if;
  v_performance := replace(v_performance,v_old,v_new);

  v_old := 'least(greatest(ppc_bagged_mt-p3_ppc_mt,0),greatest(p2_total_mt-p2_opc_mt,0)) as p2_ppc_mt';
  v_new := 'case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(ppc_bagged_mt-p3_ppc_mt,0) else least(greatest(ppc_bagged_mt-p3_ppc_mt,0),greatest(p2_total_mt-p2_opc_mt,0)) end as p2_ppc_mt';
  if position(v_old in v_performance)=0 then raise exception 'Packer rounding migration: P2 PPC performance anchor not found'; end if;
  v_performance := replace(v_performance,v_old,v_new);

  execute v_performance;
end
$migration$;
