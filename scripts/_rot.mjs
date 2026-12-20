import { config } from "dotenv"; config({path:".env.local"});
import * as M from "../src/lib/planilha/sugerirMetrica";
import { createClient } from "@supabase/supabase-js";
import * as P from "../src/lib/planilha/parseTreino";
const s=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const {data:pl}=await s.from("training_plans").select("id,arquivo_url").eq("id","f6c792de-68c2-49bf-9bba-6efb81956ff7").single();
const {data:f}=await s.storage.from("training-plans").download(pl.arquivo_url);
const t=P.parseTreino(Buffer.from(await f.arrayBuffer()));
for(const d of t.semanas[0].dias){console.log("\n##",d.chave,d.titulo);for(const i of P.roteiroDaSessao(d))console.log(i.tipo==="texto"?`   [${i.bloco.tipo}] ${i.bloco.texto}`:`   #${i.unidade.itemIndex} ${i.unidade.rotulo} || ${i.unidade.detalhe??""} => ${M.sugerirMetricas(i.unidade.rotulo,i.unidade.detalhe).opcoes}`)}
