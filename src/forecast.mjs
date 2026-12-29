const percent=n=>Number.isFinite(n)&&n>=0&&n<=100;
export function parseForecast(data){
  const o=data?.reset_outlook;
  const updated=Date.parse(o?.updated_at);
  const {rounded_24h:day,rounded_48h:twoDays,commitment_floor_percent:chance}=o?.probabilities||{};
  if(o?.scope!=='global_or_new_banked'||!Number.isFinite(updated)||!percent(day)||!percent(twoDays)||day>twoDays)return null;
  const signal=o.display_signal;
  const target=Date.parse(signal?.window?.target_at||signal?.window?.end_at);
  const announced=['promise','dated_commitment'].includes(signal?.signal_type)&&percent(chance);
  return {updated,day,twoDays,...(announced?{chance,summary:signal.summary?.replace(/https?:\/\/\S+/g,'').trim().slice(0,240),...(Number.isFinite(target)?{target}:{})}:{})};
}

// Never wait for a third-party service when reading account usage.
export function forecastCache(request=fetch,clock=Date.now){
  let value=null,next=0,pending=false;
  function read(){
    const now=clock();
    if(!pending&&now>=next){
      pending=Promise.resolve().then(()=>request('https://codex-reset.com/api/forecast',{redirect:'error',signal:AbortSignal.timeout(5000)}))
        .then(async response=>{
          if(!response.ok)throw Error();
          const parsed=parseForecast(await response.json());
          if(!parsed||parsed.updated>clock()+300000||parsed.updated<clock()-1800000)throw Error();
          value=parsed;
          next=clock()+300000;
        }).catch(()=>{next=clock()+60000;}).finally(()=>{pending=false;});
    }
    if(!value||now-value.updated>1800000)return null;
    if(value.target<=now)return {updated:value.updated,day:value.day,twoDays:value.twoDays};
    return value;
  }
  read.refresh=async()=>{
    next=0;
    read();
    await pending;
    if(!value||next-clock()<=60000)throw Error('Reset signal could not be refreshed.');
    return read();
  };
  return read;
}
