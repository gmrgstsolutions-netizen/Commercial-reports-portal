-- Correct the fresh-date packing grade priority:
-- P1 receives OPC first; P3 receives PPC first, then any remaining OPC;
-- P2 receives remaining OPC first, then remaining PPC.
-- The previous CTE order allocated PPC to P2 before considering P3.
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
  v_end := v_start + strpos(substr(v_stop, v_start), '  daily_production as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected allocation CTE block in get_packing_plant_stoppage_report';
  end if;

  v_new := $cte$  p1_allocation as (
    select *, least(opc_bagged_mt,p1_capacity_mt) as p1_opc_mt
    from allocation_capacity
  ),
  p3_ppc_allocation as (
    select *, least(ppc_bagged_mt,p3_capacity_mt) as p3_ppc_mt
    from p1_allocation
  ),
  p3_opc_allocation as (
    select *, least(
      greatest(opc_bagged_mt-p1_opc_mt,0),
      greatest(p3_capacity_mt-p3_ppc_mt,0)
    ) as p3_opc_mt
    from p3_ppc_allocation
  ),
  p2_opc_allocation as (
    select *, least(
      greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),
      p2_capacity_mt
    ) as p2_opc_mt
    from p3_opc_allocation
  ),
  final_allocation as (
    select *, least(
      greatest(ppc_bagged_mt-p3_ppc_mt,0),
      greatest(p2_capacity_mt-p2_opc_mt,0)
    ) as p2_ppc_mt
    from p2_opc_allocation
  ),
$cte$;
  v_stop := left(v_stop,v_start-1)||v_new||substr(v_stop,v_end);
  execute v_stop;

  v_perf := pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure);
  v_start := strpos(v_perf, '  p1_grade_allocation as (');
  v_end := v_start + strpos(substr(v_perf,v_start), '  grade_rows as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected allocation CTE block in get_packing_plant_performance_report';
  end if;

  v_new := $cte$  p1_grade_allocation as (
    select *,least(opc_bagged_mt,p1_total_mt) as p1_opc_mt
    from daily_allocation_base
  ),
  p3_ppc_grade_allocation as (
    select *,least(ppc_bagged_mt,p3_total_mt) as p3_ppc_mt
    from p1_grade_allocation
  ),
  p3_opc_grade_allocation as (
    select *,least(
      greatest(opc_bagged_mt-p1_opc_mt,0),
      greatest(p3_total_mt-p3_ppc_mt,0)
    ) as p3_opc_mt
    from p3_ppc_grade_allocation
  ),
  p2_opc_grade_allocation as (
    select *,least(
      greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),
      p2_total_mt
    ) as p2_opc_mt
    from p3_opc_grade_allocation
  ),
  final_grade_allocation as (
    select *,least(
      greatest(ppc_bagged_mt-p3_ppc_mt,0),
      greatest(p2_total_mt-p2_opc_mt,0)
    ) as p2_ppc_mt
    from p2_opc_grade_allocation
  ),
$cte$;
  v_perf := left(v_perf,v_start-1)||v_new||substr(v_perf,v_end);
  execute v_perf;

  if position('p3_ppc_mt' in pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure))=0
     or position('p2_ppc_mt' in pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure))=0
     or position('p3_ppc_mt' in pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure))=0
     or position('p2_ppc_mt' in pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure))=0 then
    raise exception 'Grade priority function verification failed';
  end if;
end
$migration$;