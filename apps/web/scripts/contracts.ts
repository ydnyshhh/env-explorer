import {writeFileSync} from "node:fs";
import {z} from "zod";
import {legacySchemas,reviewLineage,reviewTraceBundle,reviewTraceManifest,workspaceDemo} from "../lib/contracts";
const variants=Object.entries(legacySchemas).map(([kind,schema])=>({
 type:"object",required:["kind","classification","body"],additionalProperties:false,
 properties:{kind:{const:kind},classification:{enum:["public_documentation","approved_reviewer"]},body:z.toJSONSchema(schema,{unrepresentable:"any"})},
}));
writeFileSync(new URL("../../../packages/contracts/v1/record.schema.json",import.meta.url),JSON.stringify({"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://environment-explorer.invalid/contracts/v1/record.schema.json",title:"Reviewer projection v1.0",oneOf:variants},null,2)+"\n");
writeFileSync(new URL("../../../packages/contracts/v1.1/lineage.schema.json",import.meta.url),JSON.stringify(z.toJSONSchema(reviewLineage),null,2)+"\n");
writeFileSync(new URL("../../../packages/contracts/v1.1/workspace-demo.schema.json",import.meta.url),JSON.stringify(z.toJSONSchema(workspaceDemo),null,2)+"\n");
for(const [name,schema] of Object.entries({bundle:reviewTraceBundle,manifest:reviewTraceManifest})){
 writeFileSync(new URL("../../../packages/contracts/v1.1/trace-"+name+".schema.json",import.meta.url),JSON.stringify(z.toJSONSchema(schema,{unrepresentable:"any"}),null,2)+"\n");
}
