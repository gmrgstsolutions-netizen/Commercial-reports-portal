-- READ-ONLY REGRESSION HARNESS
-- Production project: arimgpcocnbuumwfxkmp
-- Run only with an active administrator JWT context. This creates a pg_temp function,
-- runs the live RPC for the baseline, then runs an isolated two-stage test copy.
-- All work is inside a transaction and is rolled back. No persistent DB object/data changes.

begin;
select set_config('request.jwt.claim.sub',
  (select id::text from public.profiles where email='gmrgstsolutions@gmail.com'
    and role='admin' and is_active limit 1),true);
select set_config('request.jwt.claim.role','authenticated',true);

CREATE FUNCTION pg_temp.get_weighbridge_transaction_report_two_stage_test(p_date_from date, p_date_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  w record;
  v_phase integer;
  i record;
  v_rows jsonb := '[]'::jsonb;
  v_invoices jsonb;
  v_candidate_keys text[];
  v_invoice_nos text[];
  v_invoice_qtys numeric[];
  v_invoice_dates date[];
  v_item_codes text[];
  v_total numeric;
  v_diff numeric;
  v_tolerance numeric;
  v_count integer;
  v_matched boolean;
  v_status text;
  v_reason text;
  v_duplicate_count integer;
  v_qty_matched_count integer:=0;
  v_invoice_missing boolean;
begin
  perform private.assert_viewer_report_permission('weighbridge_transaction');
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then select date_from,date_to into p_date_from,p_date_to from private.apply_viewer_date_range(p_date_from,p_date_to); end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Select a valid transaction date range';
  end if;
  if p_date_to - p_date_from > 92 then
    raise exception 'Select a date range of 93 days or less';
  end if;
  if not exists(
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active and role in ('viewer','admin')
  ) then
    raise exception 'Viewer or administrator access required';
  end if;

  create temporary table wb_txn_used(
    line_key text primary key
  ) on commit drop;

  create temporary table wb_txn_result(
    seq bigint generated always as identity primary key,
    wb_line_key text unique not null,
    match_level integer not null,
    payload jsonb not null
  ) on commit drop;


  -- Keep uploaded records intact. Select the newest copy only when the full
  -- operational identity agrees and copies are at most one day apart.
  create temporary table wb_txn_canonical on commit drop as
  with raw as (
    select *, lag(second_date) over(
      partition by pass_no,vehicle_no,rf_code,material,dc_no,dc_qty,first_weight,first_time,second_weight,second_time,net_weight,(second_date-first_date)
      order by second_date,uploaded_at,line_key
    ) as previous_date
    from private.weighbridge_completed
    where second_date between p_date_from-1 and p_date_to+1
      and upper(btrim(weigh_type)) in ('CEMENT','CLN','CLINKER')
  ), clustered as (
    select *,sum(case when previous_date is null or second_date-previous_date>1
      or coalesce(pass_no,'')='' or first_time is null or second_time is null
      then 1 else 0 end) over(
      partition by pass_no,vehicle_no,rf_code,material,dc_no,dc_qty,first_weight,first_time,second_weight,second_time,net_weight,(second_date-first_date)
      order by second_date,uploaded_at,line_key rows unbounded preceding
    ) as copy_group from raw
  ), ranked as (
    select *,row_number() over(
      partition by pass_no,vehicle_no,rf_code,material,dc_no,dc_qty,first_weight,first_time,second_weight,second_time,net_weight,(second_date-first_date),copy_group
      order by uploaded_at desc,line_key desc
    ) as copy_rank from clustered
  )
  select * from ranked where copy_rank=1
    and second_date between p_date_from and p_date_to;
  analyze wb_txn_canonical;

  select greatest(0,count(*)-(select count(*) from pg_temp.wb_txn_canonical))
    into v_duplicate_count from private.weighbridge_completed
    where second_date between p_date_from and p_date_to
      and upper(btrim(weigh_type)) in ('CEMENT','CLN','CLINKER');

  create temporary table wb_txn_candidates on commit drop as
  select s.line_key,
    coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),''),'') as source_ref,
    case when coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),'')) is null
      then s.line_key else 'invoice:'||upper(coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),''))) end as invoice_key,
    s.qty,s.report_date,s.product_code,
    regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g') as vehicle_key,
    case when upper(btrim(s.product_code)) in ('CLN','CLINKER') then 'CLN'
      when upper(btrim(s.product_code)) like 'OPC%' or upper(btrim(s.product_code)) like 'PPC%'
        or upper(btrim(s.product_code)) in ('PPCH','PPCL','CEMENT') then 'CEMENT'
      else upper(btrim(s.product_code)) end as product_group
  from private.report_saved_lines s
  left join private.cement_dispatch_details d on d.line_key=s.line_key
  where s.kind='invoiced' and s.qty>0
    and not (upper(btrim(s.product_code)) in ('CLN','CLINKER')
      and exists(select 1 from private.clinker_dispatch_source_files f
        where s.report_date between f.period_from and f.period_to))
    and s.report_date between p_date_from-1 and p_date_to+1
    and not exists(select 1 from private.cancelled_dispatch_invoices c
      where c.invoice_no=upper(coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),''),''))
    );

  insert into pg_temp.wb_txn_candidates(line_key,source_ref,invoice_key,qty,report_date,product_code,vehicle_key,product_group)
  select 'clinker-invoice:'||d.invoice_no,d.invoice_no,'invoice:'||upper(d.invoice_no),
    d.qty,d.dispatch_date,d.product_code,
    regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g'),'CLN'
  from private.clinker_dispatch_invoices d
  join private.clinker_dispatch_source_files f on f.source_key=d.source_key
  where d.dispatch_date between p_date_from-1 and p_date_to+1
    and not exists(select 1 from private.cancelled_dispatch_invoices c
      where c.invoice_no=upper(btrim(d.invoice_no)));

  create index wb_txn_candidates_vehicle_date_idx
    on wb_txn_candidates(vehicle_key,product_group,report_date);
  analyze wb_txn_candidates;

  -- Complete each stronger pass for all rows before starting a weaker pass.
  for v_phase in 1..4 loop
  for w in
    select *
    from pg_temp.wb_txn_canonical c
    where v_phase=1 or exists(select 1 from pg_temp.wb_txn_result r
      where r.wb_line_key=c.line_key and r.payload->>'remarks'='NO MATCH')
    order by second_date,second_time nulls last,pass_no,line_key
  loop
    v_candidate_keys:=array[]::text[];
    v_invoice_nos:=array[]::text[];
    v_invoice_qtys:=array[]::numeric[];
    v_invoice_dates:=array[]::date[];
    v_item_codes:=array[]::text[];
    v_total:=0;
    v_count:=0;
    v_matched:=false;

    v_reason:='';
    v_invoice_missing:=false;
    -- Search combinations rather than stopping at the first oversized invoice.
    -- Array ordering preserves the first matching candidate order.
    if v_phase<4 then
    with recursive candidates as materialized (
      select s.*,row_number() over(order by abs(s.report_date-w.second_date),
        s.report_date,s.source_ref,s.line_key)::integer as candidate_rank,
        abs(s.report_date-w.second_date) as date_distance
      from pg_temp.wb_txn_candidates s
      where (v_phase=3 or s.report_date between w.second_date-1 and w.second_date+1)
        and (v_phase=1 or s.source_ref<>'')
        and s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
        and s.vehicle_key<>''
        and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER') or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
        and s.qty<coalesce(w.net_weight,0)/0.99
        and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)
    ), combinations as (
      select array[c.candidate_rank] as ranks,array[c.invoice_key] as keys,
        array[c.source_ref] as numbers,array[c.qty] as quantities,
        array[c.report_date] as dates,array[c.product_code] as codes,
        c.qty as total,c.candidate_rank as last_rank,c.date_distance as distance
      from candidates c
      union all
      select a.ranks||c.candidate_rank,a.keys||c.invoice_key,
        a.numbers||c.source_ref,a.quantities||c.qty,a.dates||c.report_date,
        a.codes||c.product_code,a.total+c.qty,c.candidate_rank,
        a.distance+c.date_distance
      from combinations a join candidates c on c.candidate_rank>a.last_rank
      where cardinality(a.ranks)<5
        and not(c.invoice_key=any(a.keys))
        and a.total+c.qty<coalesce(w.net_weight,0)/0.99
        and abs((coalesce(w.net_weight,0)-a.total)/a.total*100)>=1
    )
    select keys,numbers,quantities,dates,codes,total
      into v_candidate_keys,v_invoice_nos,v_invoice_qtys,v_invoice_dates,v_item_codes,v_total
    from combinations
    where abs((coalesce(w.net_weight,0)-total)/total*100)<1
    order by distance,ranks
    limit 1;
    v_matched:=found;
    else
      -- Truck-only fallback is an association for review, not a quantity match.
      select array[s.invoice_key],array[s.source_ref],array[s.qty],
        array[s.report_date],array[s.product_code],s.qty
        into v_candidate_keys,v_invoice_nos,v_invoice_qtys,v_invoice_dates,v_item_codes,v_total
      from pg_temp.wb_txn_candidates s
      where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
        and s.vehicle_key<>'' and s.source_ref<>''
        and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER')
          or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
        and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)
      order by abs(s.report_date-w.second_date),s.report_date,s.source_ref,s.line_key
      limit 1;
      v_matched:=found;
    end if;
    if v_matched then
      v_diff:=coalesce(w.net_weight,0)-v_total;
      v_tolerance:=v_diff/v_total*100;
      v_invoice_missing:=exists(select 1 from unnest(v_invoice_nos) n where coalesce(n,'')='');
      if v_phase<4 then v_qty_matched_count:=v_qty_matched_count+1; end if;
    else
      if not exists(select 1 from pg_temp.wb_txn_candidates s
          where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
            and s.report_date between w.second_date-1 and w.second_date+1) then
        v_reason:='No dispatch record for this truck within +/-1 day';
      elsif not exists(select 1 from pg_temp.wb_txn_candidates s
          where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
            and s.report_date between w.second_date-1 and w.second_date+1
            and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER') or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
            and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)) then
        v_reason:='Matching product invoices already assigned or unavailable';
      else
        v_reason:='Available invoice quantities do not reconcile below 1%';
      end if;
    end if;

    if v_matched then
      insert into pg_temp.wb_txn_used(line_key)
      select unnest(v_candidate_keys)
      on conflict do nothing;
      select coalesce(jsonb_agg(jsonb_build_object(
        'invoice_no',v_invoice_nos[x],
        'invoice_date',v_invoice_dates[x],
        'quantity',v_invoice_qtys[x],
        'item_code',v_item_codes[x]
      ) order by x),'[]'::jsonb)
      into v_invoices
      from generate_subscripts(v_invoice_nos,1) x;
      v_status:=case when v_phase=4 then 'TRUCK ONLY - REVIEW'
        when v_phase=3 then 'TRUCK+QTY'
        when v_invoice_missing then 'INVOICE NO MISSING'
        when abs(v_diff)<0.005 then 'MATCHED' else 'WITHIN 1%' end;
      if v_phase=3 then v_reason:='Fallback: truck and quantity below 1%; date window relaxed';
      elsif v_phase=4 then v_reason:='Fallback: truck only; invoice date and quantity require review'; end if;
      if v_invoice_missing then v_reason:='Dispatch quantity matches, but invoice number is missing from saved source data'; end if;
    else
      v_total:=0;
      v_diff:=coalesce(w.net_weight,0);
      v_tolerance:=null;
      v_invoices:='[]'::jsonb;
      v_status:='NO MATCH';
    end if;

    insert into pg_temp.wb_txn_result(wb_line_key,match_level,payload)
    values(w.line_key,v_phase,jsonb_build_object(
      'month',case when v_matched then to_char(v_invoice_dates[1],'Mon-YYYY') else '' end,
      'pass_no',w.pass_no,'rf_code',w.rf_code,'vehicle_no',w.vehicle_no,
      'dc_no',w.dc_no,'dc_date',w.dc_date,'dc_qty',w.dc_qty,
      'material',w.material,'to_place',w.to_place,'transporter',w.transporter,
      'weigh_type',w.weigh_type,'shift',w.shift,
      'first_weight',w.first_weight,'first_date',w.first_date,'first_time',w.first_time,
      'second_weight',w.second_weight,'second_date',w.second_date,'second_time',w.second_time,
      'net_weight',w.net_weight,'time_diff',w.time_diff,
      'invoice_date',case when v_matched then v_invoice_dates[1] else null end,
      'invoices',v_invoices,'total_invoice_qty',v_total,'difference_qty',v_diff,
      'tolerance_percent',v_tolerance,'remarks',v_status,'unmatched_reason',v_reason,
      'item_code',case when v_matched then v_item_codes[1] else coalesce(w.material,'') end,
      'match_method',case when not v_matched then 'UNMATCHED' when v_phase<3 then 'TRUCK_DATE_QUANTITY' when v_phase=3 then 'TRUCK_QUANTITY' else 'TRUCK_ONLY' end
    )) on conflict(wb_line_key) do update set payload=excluded.payload,match_level=excluded.match_level;
  end loop;
  end loop;


  -- TEST ONLY: after the unchanged baseline four-phase allocation, append direct Cement
  -- invoices and retry only rows still marked NO MATCH. wb_txn_used retains all prior allocations.
  insert into pg_temp.wb_txn_candidates(line_key,source_ref,invoice_key,qty,report_date,product_code,vehicle_key,product_group)
  select 'cement-invoice:'||d.invoice_no,d.invoice_no,'invoice:'||upper(btrim(d.invoice_no)),
    d.qty,d.dispatch_date,d.product_code,
    regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g'),
    case when upper(btrim(d.product_code)) in ('CLN','CLINKER') then 'CLN'
      when upper(btrim(d.product_code)) like 'OPC%' or upper(btrim(d.product_code)) like 'PPC%'
        or upper(btrim(d.product_code)) in ('PPCH','PPCL','CEMENT') then 'CEMENT'
      else upper(btrim(d.product_code)) end
  from private.cement_dispatch_details d
  where d.dispatch_date between p_date_from-1 and p_date_to+1
    and d.qty>0 and nullif(btrim(d.vehicle_no),'') is not null
    and not exists(select 1 from private.cancelled_dispatch_invoices c
      where c.invoice_no=upper(btrim(d.invoice_no)))
    and not exists(select 1 from private.report_saved_lines s
      left join private.cement_dispatch_details linked on linked.line_key=s.line_key
      where s.kind='invoiced'
        and upper(regexp_replace(coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(linked.invoice_no),''),''),'[^A-Z0-9]','','g'))
          = upper(regexp_replace(d.invoice_no,'[^A-Z0-9]','','g')))
    and not exists(select 1 from pg_temp.wb_txn_candidates c
      where c.invoice_key='invoice:'||upper(btrim(d.invoice_no)));
  analyze pg_temp.wb_txn_candidates;

  -- Second pass: repeat the same four phases only for rows still marked NO MATCH.
  for v_phase in 1..4 loop
  for w in
    select *
    from pg_temp.wb_txn_canonical c
    where exists(select 1 from pg_temp.wb_txn_result r
      where r.wb_line_key=c.line_key and r.payload->>'remarks'='NO MATCH')
    order by second_date,second_time nulls last,pass_no,line_key
  loop
    v_candidate_keys:=array[]::text[];
    v_invoice_nos:=array[]::text[];
    v_invoice_qtys:=array[]::numeric[];
    v_invoice_dates:=array[]::date[];
    v_item_codes:=array[]::text[];
    v_total:=0;
    v_count:=0;
    v_matched:=false;

    v_reason:='';
    v_invoice_missing:=false;
    -- Search combinations rather than stopping at the first oversized invoice.
    -- Array ordering preserves the first matching candidate order.
    if v_phase<4 then
    with recursive candidates as materialized (
      select s.*,row_number() over(order by abs(s.report_date-w.second_date),
        s.report_date,s.source_ref,s.line_key)::integer as candidate_rank,
        abs(s.report_date-w.second_date) as date_distance
      from pg_temp.wb_txn_candidates s
      where (v_phase=3 or s.report_date between w.second_date-1 and w.second_date+1)
        and (v_phase=1 or s.source_ref<>'')
        and s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
        and s.vehicle_key<>''
        and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER') or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
        and s.qty<coalesce(w.net_weight,0)/0.99
        and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)
    ), combinations as (
      select array[c.candidate_rank] as ranks,array[c.invoice_key] as keys,
        array[c.source_ref] as numbers,array[c.qty] as quantities,
        array[c.report_date] as dates,array[c.product_code] as codes,
        c.qty as total,c.candidate_rank as last_rank,c.date_distance as distance
      from candidates c
      union all
      select a.ranks||c.candidate_rank,a.keys||c.invoice_key,
        a.numbers||c.source_ref,a.quantities||c.qty,a.dates||c.report_date,
        a.codes||c.product_code,a.total+c.qty,c.candidate_rank,
        a.distance+c.date_distance
      from combinations a join candidates c on c.candidate_rank>a.last_rank
      where cardinality(a.ranks)<5
        and not(c.invoice_key=any(a.keys))
        and a.total+c.qty<coalesce(w.net_weight,0)/0.99
        and abs((coalesce(w.net_weight,0)-a.total)/a.total*100)>=1
    )
    select keys,numbers,quantities,dates,codes,total
      into v_candidate_keys,v_invoice_nos,v_invoice_qtys,v_invoice_dates,v_item_codes,v_total
    from combinations
    where abs((coalesce(w.net_weight,0)-total)/total*100)<1
    order by distance,ranks
    limit 1;
    v_matched:=found;
    else
      -- Truck-only fallback is an association for review, not a quantity match.
      select array[s.invoice_key],array[s.source_ref],array[s.qty],
        array[s.report_date],array[s.product_code],s.qty
        into v_candidate_keys,v_invoice_nos,v_invoice_qtys,v_invoice_dates,v_item_codes,v_total
      from pg_temp.wb_txn_candidates s
      where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
        and s.vehicle_key<>'' and s.source_ref<>''
        and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER')
          or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
        and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)
      order by abs(s.report_date-w.second_date),s.report_date,s.source_ref,s.line_key
      limit 1;
      v_matched:=found;
    end if;
    if v_matched then
      v_diff:=coalesce(w.net_weight,0)-v_total;
      v_tolerance:=v_diff/v_total*100;
      v_invoice_missing:=exists(select 1 from unnest(v_invoice_nos) n where coalesce(n,'')='');
      if v_phase<4 then v_qty_matched_count:=v_qty_matched_count+1; end if;
    else
      if not exists(select 1 from pg_temp.wb_txn_candidates s
          where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
            and s.report_date between w.second_date-1 and w.second_date+1) then
        v_reason:='No dispatch record for this truck within +/-1 day';
      elsif not exists(select 1 from pg_temp.wb_txn_candidates s
          where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
            and s.report_date between w.second_date-1 and w.second_date+1
            and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER') or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
            and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)) then
        v_reason:='Matching product invoices already assigned or unavailable';
      else
        v_reason:='Available invoice quantities do not reconcile below 1%';
      end if;
    end if;

    if v_matched then
      insert into pg_temp.wb_txn_used(line_key)
      select unnest(v_candidate_keys)
      on conflict do nothing;
      select coalesce(jsonb_agg(jsonb_build_object(
        'invoice_no',v_invoice_nos[x],
        'invoice_date',v_invoice_dates[x],
        'quantity',v_invoice_qtys[x],
        'item_code',v_item_codes[x]
      ) order by x),'[]'::jsonb)
      into v_invoices
      from generate_subscripts(v_invoice_nos,1) x;
      v_status:=case when v_phase=4 then 'TRUCK ONLY - REVIEW'
        when v_phase=3 then 'TRUCK+QTY'
        when v_invoice_missing then 'INVOICE NO MISSING'
        when abs(v_diff)<0.005 then 'MATCHED' else 'WITHIN 1%' end;
      if v_phase=3 then v_reason:='Fallback: truck and quantity below 1%; date window relaxed';
      elsif v_phase=4 then v_reason:='Fallback: truck only; invoice date and quantity require review'; end if;
      if v_invoice_missing then v_reason:='Dispatch quantity matches, but invoice number is missing from saved source data'; end if;
    else
      v_total:=0;
      v_diff:=coalesce(w.net_weight,0);
      v_tolerance:=null;
      v_invoices:='[]'::jsonb;
      v_status:='NO MATCH';
    end if;

    insert into pg_temp.wb_txn_result(wb_line_key,match_level,payload)
    values(w.line_key,v_phase,jsonb_build_object(
      'month',case when v_matched then to_char(v_invoice_dates[1],'Mon-YYYY') else '' end,
      'pass_no',w.pass_no,'rf_code',w.rf_code,'vehicle_no',w.vehicle_no,
      'dc_no',w.dc_no,'dc_date',w.dc_date,'dc_qty',w.dc_qty,
      'material',w.material,'to_place',w.to_place,'transporter',w.transporter,
      'weigh_type',w.weigh_type,'shift',w.shift,
      'first_weight',w.first_weight,'first_date',w.first_date,'first_time',w.first_time,
      'second_weight',w.second_weight,'second_date',w.second_date,'second_time',w.second_time,
      'net_weight',w.net_weight,'time_diff',w.time_diff,
      'invoice_date',case when v_matched then v_invoice_dates[1] else null end,
      'invoices',v_invoices,'total_invoice_qty',v_total,'difference_qty',v_diff,
      'tolerance_percent',v_tolerance,'remarks',v_status,'unmatched_reason',v_reason,
      'item_code',case when v_matched then v_item_codes[1] else coalesce(w.material,'') end,
      'match_method',case when not v_matched then 'UNMATCHED' when v_phase<3 then 'TRUCK_DATE_QUANTITY' when v_phase=3 then 'TRUCK_QUANTITY' else 'TRUCK_ONLY' end
    )) on conflict(wb_line_key) do update set payload=excluded.payload,match_level=excluded.match_level;
  end loop;
  end loop;

  select coalesce(jsonb_agg(payload order by seq),'[]'::jsonb)
  into v_rows
  from pg_temp.wb_txn_result;

  return jsonb_build_object(
    'date_from',p_date_from,'date_to',p_date_to,
    'tolerance_percent',1,'rows',v_rows,
    'total_count',jsonb_array_length(v_rows),
    'duplicate_rows_excluded',v_duplicate_count,'quantity_matched_count',v_qty_matched_count
  );
end
$function$
;

-- Baseline: exact current Production function and original four-phase allocation.
create temporary table wb_original_result as
select public.get_weighbridge_transaction_report('2026-12-19','2026-12-23') j;

-- Remove only the baseline function's temporary working tables so the test copy can
-- create its own tables. The original JSON result remains in wb_original_result.
drop table pg_temp.wb_txn_result,pg_temp.wb_txn_candidates,
           pg_temp.wb_txn_canonical,pg_temp.wb_txn_used;

-- Proposed: original allocation completes first; direct Cement candidates are added
-- afterwards; the exact same four phases retry only rows still marked NO MATCH.
create temporary table wb_proposed_result as
select pg_temp.get_weighbridge_transaction_report_two_stage_test('2026-12-19','2026-12-23') j;

-- Fail the script if the test changes any previously matched/review row, duplicates an
-- invoice allocation, allocates a cancelled invoice, or exceeds the five-invoice cap.
do $assert$
declare
  v_bad integer;
begin
  select count(*) into v_bad
  from (
    select o.payload old_payload,n.payload new_payload
    from wb_original_result original
    cross join lateral jsonb_array_elements(original.j->'rows') o(payload)
    join wb_proposed_result p on true
    cross join lateral jsonb_array_elements(p.j->'rows') n(payload)
    where o.payload->>'pass_no'=n.payload->>'pass_no'
      and o.payload->>'second_date'=n.payload->>'second_date'
      and o.payload->>'remarks'<>'NO MATCH'
      and o.payload is distinct from n.payload
  ) changed;
  if v_bad<>0 then raise exception 'Previously matched/review payload changed: %',v_bad; end if;

  select count(*) into v_bad from (
    select iv->>'invoice_no' invoice_no
    from wb_proposed_result,jsonb_array_elements(j->'rows') x,
         jsonb_array_elements(x->'invoices') iv
    where nullif(iv->>'invoice_no','') is not null
    group by iv->>'invoice_no' having count(*)>1
  ) duplicate_invoices;
  if v_bad<>0 then raise exception 'Duplicate invoice allocations: %',v_bad; end if;

  select count(*) into v_bad
  from wb_proposed_result,jsonb_array_elements(j->'rows') x,
       jsonb_array_elements(x->'invoices') iv
  join private.cancelled_dispatch_invoices c
    on c.invoice_no=upper(btrim(iv->>'invoice_no'));
  if v_bad<>0 then raise exception 'Cancelled invoice allocations: %',v_bad; end if;

  select count(*) into v_bad
  from wb_proposed_result,jsonb_array_elements(j->'rows') x
  where jsonb_array_length(x->'invoices')>5;
  if v_bad<>0 then raise exception 'Five-invoice combination cap violated: %',v_bad; end if;
end
$assert$;

with original_rows as (
  select x payload from wb_original_result,jsonb_array_elements(j->'rows') x
), proposed_rows as (
  select x payload from wb_proposed_result,jsonb_array_elements(j->'rows') x
), changed as (
  select o.payload old_payload,n.payload new_payload
  from original_rows o join proposed_rows n
    on o.payload->>'pass_no'=n.payload->>'pass_no'
   and o.payload->>'second_date'=n.payload->>'second_date'
  where o.payload is distinct from n.payload
), assigned as (
  select iv->>'invoice_no' invoice_no
  from wb_proposed_result,jsonb_array_elements(j->'rows') x,
       jsonb_array_elements(x->'invoices') iv
)
select jsonb_build_object(
  'baseline_rows',(select (j->>'total_count')::int from wb_original_result),
  'proposed_rows',(select (j->>'total_count')::int from wb_proposed_result),
  'baseline_quantity_matches',(select (j->>'quantity_matched_count')::int from wb_original_result),
  'proposed_quantity_matches',(select (j->>'quantity_matched_count')::int from wb_proposed_result),
  'baseline_no_match',(select count(*) from original_rows where payload->>'remarks'='NO MATCH'),
  'newly_resolved',(select count(*) from changed where old_payload->>'remarks'='NO MATCH' and new_payload->>'remarks'<>'NO MATCH'),
  'still_unmatched',(select count(*) from proposed_rows where payload->>'remarks'='NO MATCH'),
  'previously_matched_or_review_changed',(select count(*) from changed where old_payload->>'remarks'<>'NO MATCH'),
  'duplicate_invoice_allocations',(select count(*) from (select invoice_no from assigned where nullif(invoice_no,'') is not null group by invoice_no having count(*)>1) d)
);
rollback;
