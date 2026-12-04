-- PPCSUPERL is a historical PPC bagged dispatch product. Include it consistently
-- in Packing Plant Performance dispatch totals and the legacy stoppage report's
-- bagged dispatch quantity. Historical production quantities are already reconciled
-- against this complete PPC bagged product family.
do $migration$
declare
  v_perf text;
  v_stop text;
begin
  v_perf := pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure);
  if position('PPCSUPERL' in v_perf) = 0 then
    if position('(''PPCH'',''PPCL'',''PPCB'')' in v_perf) = 0
       or position('(''OPC53H'',''PPCH'',''PPCL'')' in v_perf) = 0
       or position('(''OPC53H'',''PPCH'',''PPCL'',''OPC53B'',''PPCB'')' in v_perf) = 0 then
      raise exception 'Unexpected get_packing_plant_performance_report product-code mapping; refusing partial update';
    end if;
    v_perf := replace(v_perf,
      '(''PPCH'',''PPCL'',''PPCB'')',
      '(''PPCH'',''PPCL'',''PPCSUPERL'',''PPCB'')');
    v_perf := replace(v_perf,
      '(''OPC53H'',''PPCH'',''PPCL'')',
      '(''OPC53H'',''PPCH'',''PPCL'',''PPCSUPERL'')');
    v_perf := replace(v_perf,
      '(''OPC53H'',''PPCH'',''PPCL'',''OPC53B'',''PPCB'')',
      '(''OPC53H'',''PPCH'',''PPCL'',''PPCSUPERL'',''OPC53B'',''PPCB'')');
    execute v_perf;
  end if;

  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);
  if position('PPCSUPERL' in v_stop) = 0 then
    if position('(''OPC53H'',''PPCH'',''PPCL'')' in v_stop) = 0 then
      raise exception 'Unexpected get_packing_plant_stoppage_report product-code mapping; refusing partial update';
    end if;
    v_stop := replace(v_stop,
      '(''OPC53H'',''PPCH'',''PPCL'')',
      '(''OPC53H'',''PPCH'',''PPCL'',''PPCSUPERL'')');
    execute v_stop;
  end if;

  if position('PPCSUPERL' in pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure)) = 0
     or position('PPCSUPERL' in pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure)) = 0 then
    raise exception 'PPCSUPERL mapping verification failed';
  end if;
end
$migration$;
