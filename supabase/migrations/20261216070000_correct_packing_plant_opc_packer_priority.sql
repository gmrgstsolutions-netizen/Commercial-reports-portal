-- Correct fresh-date Packing Plant OPC allocation priority.
-- Historical grade-wise actuals through 03-Dec-2026 remain authoritative.
-- Fresh dispatch-derived allocation:
--   P1 receives OPC only.
--   Residual OPC goes to P2 before P3.
--   P3 receives PPC before any residual OPC.
--   P2 may receive remaining PPC only after its OPC allocation.
-- All half-MT rounding remains capacity-bounded; no grade or unit is over-allocated
-- beyond its rounded available capacity. Bulk allocation is unchanged.

do $migration$
declare
  v_stop text;
  v_perf text;
  v_start integer;
  v_end integer;
  v_new text;
begin
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);
  v_start := strpos(v_stop, '  p1_allocation as (');
  v_end := strpos(v_stop, '  daily_production as (');
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected stoppage allocation CTE anchors; refusing partial update';
  end if;

  v_new := $cte$  p1_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(floor(opc_bagged_mt*2)/2,round(least(opc_bagged_mt,p1_capacity_mt)*2)/2)
        else least(opc_bagged_mt,p1_capacity_mt)
      end as p1_opc_mt
    from allocation_capacity
  ),
  p2_opc_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(
            floor(greatest(opc_bagged_mt-p1_opc_mt,0)*2)/2,
            round(least(greatest(opc_bagged_mt-p1_opc_mt,0),p2_capacity_mt)*2)/2
          )
        else least(greatest(opc_bagged_mt-p1_opc_mt,0),p2_capacity_mt)
      end as p2_opc_mt
    from p1_allocation
  ),
  p3_ppc_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(floor(ppc_bagged_mt*2)/2,round(least(ppc_bagged_mt,p3_capacity_mt)*2)/2)
        else least(ppc_bagged_mt,p3_capacity_mt)
      end as p3_ppc_mt
    from p2_opc_allocation
  ),
  p3_opc_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then floor(least(
            greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0),
            greatest(p3_capacity_mt-p3_ppc_mt,0)
          )*2)/2
        else least(
          greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0),
          greatest(p3_capacity_mt-p3_ppc_mt,0)
        )
      end as p3_opc_mt
    from p3_ppc_allocation
  ),
  final_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(
            floor(greatest(ppc_bagged_mt-p3_ppc_mt,0)*2)/2,
            round(greatest(p2_capacity_mt-p2_opc_mt,0)*2)/2
          )
        else least(
          greatest(ppc_bagged_mt-p3_ppc_mt,0),
          greatest(p2_capacity_mt-p2_opc_mt,0)
        )
      end as p2_ppc_mt
    from p3_opc_allocation
  ),
$cte$;
  v_stop := left(v_stop,v_start-1) || v_new || substr(v_stop,v_end);
  execute v_stop;

  v_perf := pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure);
  v_start := strpos(v_perf, '  p1_grade_allocation as (');
  v_end := strpos(v_perf, '  grade_rows as (');
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected performance allocation CTE anchors; refusing partial update';
  end if;

  v_new := $cte$  p1_grade_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(floor(opc_bagged_mt*2)/2,round(least(opc_bagged_mt,p1_total_mt)*2)/2)
        else least(opc_bagged_mt,p1_total_mt)
      end as p1_opc_mt
    from daily_allocation_base
  ),
  p2_opc_grade_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(
            floor(greatest(opc_bagged_mt-p1_opc_mt,0)*2)/2,
            round(least(greatest(opc_bagged_mt-p1_opc_mt,0),p2_total_mt)*2)/2
          )
        else least(greatest(opc_bagged_mt-p1_opc_mt,0),p2_total_mt)
      end as p2_opc_mt
    from p1_grade_allocation
  ),
  p3_ppc_grade_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(floor(ppc_bagged_mt*2)/2,round(least(ppc_bagged_mt,p3_total_mt)*2)/2)
        else least(ppc_bagged_mt,p3_total_mt)
      end as p3_ppc_mt
    from p2_opc_grade_allocation
  ),
  p3_opc_grade_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then floor(least(
            greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0),
            greatest(p3_total_mt-p3_ppc_mt,0)
          )*2)/2
        else least(
          greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0),
          greatest(p3_total_mt-p3_ppc_mt,0)
        )
      end as p3_opc_mt
    from p3_ppc_grade_allocation
  ),
  final_grade_allocation as (
    select *,
      case
        when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0
          then least(
            floor(greatest(ppc_bagged_mt-p3_ppc_mt,0)*2)/2,
            round(greatest(p2_total_mt-p2_opc_mt,0)*2)/2
          )
        else least(
          greatest(ppc_bagged_mt-p3_ppc_mt,0),
          greatest(p2_total_mt-p2_opc_mt,0)
        )
      end as p2_ppc_mt
    from p3_opc_grade_allocation
  ),
$cte$;
  v_perf := left(v_perf,v_start-1) || v_new || substr(v_perf,v_end);
  execute v_perf;

  -- Confirm both live function definitions use P2 OPC before P3 residual OPC,
  -- preserve P3 PPC preference, and cap P2 PPC by its remaining capacity.
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);
  v_perf := pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure);
  if strpos(v_stop,'greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0)')=0
     or strpos(v_stop,'greatest(p2_capacity_mt-p2_opc_mt,0)')=0
     or strpos(v_perf,'greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0)')=0
     or strpos(v_perf,'greatest(p2_total_mt-p2_opc_mt,0)')=0 then
    raise exception 'Packing Plant OPC allocation priority verification failed';
  end if;
end
$migration$;
