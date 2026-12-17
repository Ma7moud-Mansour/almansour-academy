type Bucket={count:number;resetAt:number};
const buckets=new Map<string,Bucket>();

export function enforceRateLimit(request:Request,scope:string,identifier:string,limit:number,windowMs:number){
  return consume(`ip:${scope}:${clientIp(request)}:${identifier.trim().toLowerCase()}`,limit,windowMs);
}
// Only use a server-authenticated principal. Changing networks must not reset this budget.
export function enforceAccountLimit(scope: string, principal: string, limit: number) {
  return consume(`account:${scope}:${principal}`, limit, 60_000);
}
function consume(key:string,limit:number,windowMs:number){
  const now=Date.now(),current=buckets.get(key);
  if(!current||current.resetAt<=now){buckets.set(key,{count:1,resetAt:now+windowMs});cleanup(now);return null;}
  if(current.count>=limit){
    const retryAfter=Math.max(1,Math.ceil((current.resetAt-now)/1000));
    return Response.json({error:`محاولات كثيرة، حاول بعد ${retryAfter} ثانية`},{status:429,headers:{"Retry-After":String(retryAfter),"Cache-Control":"no-store"}});
  }
  current.count+=1;return null;
}
export function clientIp(request:Request){if(process.env.TRUST_PROXY?.toLowerCase()!=="true")return"untrusted-proxy";return request.headers.get("cf-connecting-ip")?.trim()||request.headers.get("x-real-ip")?.trim()||request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";}
// Amortize expiration sweeps. Never evict an active limit to make space.
let sweep: ReturnType<typeof buckets.entries> | undefined;
function cleanup(now:number) {
  if (buckets.size < 2000) return;
  sweep ??= buckets.entries();
  for (let i=0; i<32; i++) {
    const entry = sweep.next();
    if (entry.done) {
      sweep = undefined;
      break;
    }
    const [key,bucket] = entry.value;
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}
