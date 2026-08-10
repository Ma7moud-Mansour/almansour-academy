import { getHomepageContent } from "../../public-content";

export const dynamic="force-dynamic";

export async function GET(){
  try{
    return Response.json(await getHomepageContent(),{headers:{"Cache-Control":"public, s-maxage=300, stale-while-revalidate=600"}});
  }catch(error){
    console.error("Public content load failed",error);
    return Response.json({error:"تعذر تحميل المحتوى"},{status:503});
  }
}
