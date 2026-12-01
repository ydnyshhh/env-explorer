import {expect,test} from "@playwright/test";
import {unzipSync} from "fflate";
import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHostedShareLink,prepareHostedFixture} from "./hosted-fixture";
import {assertTraceScenario,tracePath} from "./trace-scenarios";

const dataset="toy-dataset",project="synthetic-workspace-gym";
const kitPath=`/reviewer-kits/?project=${project}&dataset=${dataset}&kit=format-demo`;
const environment="synthetic-workspace-gym:v1:monthly_segment_report";
const sampleFile="tasks/visible-workspaces/toy-task-1/inputs/report.txt";

test("authorized reviewer walks from environment to verified kit and local reproduction",async({page,browser,baseURL},testInfo)=>{
 test.setTimeout(90_000);
 const fixture=process.env.EXPLORER_TEST_KIT_FIXTURE;
 if(!fixture||!baseURL)throw new Error("Select the synthetic kit fixture and its disposable preview.");
 const origin=new URL(baseURL).origin;
 expect(new URL(origin).hostname).toBe("127.0.0.1");
 const {api,admin,file,createReviewer}=await prepareHostedFixture(fixture);
 const allowedOrigins=[origin,api],member=await createReviewer(),unassigned=await createReviewer(false);
 const other=await browser.newPage({baseURL});
 const qaPage=await browser.newPage({baseURL});
 const guest=await browser.newPage({baseURL});
 const share=createHostedShareLink();
 const manifest=JSON.parse(await readFile(resolve(fixture,"kit-candidate","manifest.json"),"utf8"));
 const approvedMember=manifest.entries.find((entry:{path:string})=>entry.path===sampleFile);
 const memberRow=file.payload.find((row:{kind:string;key:string})=>row.kind==="artifact"&&row.key===approvedMember.artifactId);
 const indexRow=file.payload.find((row:{kind:string;key:string})=>row.kind==="artifact"&&row.key==="review-kit-v1-format-demo");
 const qaRow=file.payload.find((row:{kind:string;key:string})=>row.kind==="artifact"&&row.key==="review-qa-v1-format-check");
 const indexBytes=await readFile(resolve(fixture,"review","blobs",indexRow.body.sha256+".json"));
 const downloadButton=page.getByRole("button",{name:"Download kit (.zip)",exact:true});
 const memberRequest=(url:URL)=>url.origin===api&&url.pathname.startsWith("/storage/v1/")&&decodeURIComponent(url.pathname).endsWith(memberRow.body.objectPath);

 try{
  for(const target of [page,other,qaPage,guest])await target.route("**/*",route=>allowedOrigins.includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  await page.goto(kitPath);
  await expect(page.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
  expect(new URL(page.url()).searchParams.get("next")).toBe(kitPath);
  await unassigned.inject(other);
  await other.goto(kitPath);
  await expect(other.getByRole("heading",{name:"Access has not been granted"})).toBeVisible();
  const deniedRows=await unassigned.member.from("research_records").select("id").in("id",[indexRow.id,qaRow.id,memberRow.id]);
  expect(deniedRows.error).toBeNull();
  expect(deniedRows.data).toEqual([]);
  for(const artifact of [indexRow,qaRow,memberRow]){
   expect((await unassigned.member.storage.from("research-artifacts").download(artifact.body.objectPath)).error).toBeTruthy();
  }

  await guest.goto(share.path);
  await expect(guest.getByRole("heading",{name:"Reviewer collection",exact:true})).toBeVisible();
  const guestNavigation=guest.getByRole("navigation",{name:"Main navigation"});
  await expect(guestNavigation.getByRole("link",{name:"Synthetic Workspace Gym",exact:true})).toBeVisible();
  await expect(guestNavigation.getByRole("link",{name:"RewardHack-Gym",exact:true})).toBeVisible();
  await expect(guestNavigation.getByRole("link",{name:"PolicyShift",exact:true})).toHaveCount(0);
  await expect(guestNavigation.getByRole("link",{name:"OffSecGym",exact:true})).toHaveCount(0);
  await guest.getByRole("link",{name:"See collection coverage",exact:true}).click();
  const coverage=guest.getByRole("table",{name:"Reviewer collection coverage",exact:true});
  await expect(coverage.locator("tbody tr")).toHaveCount(2);
  const workspaceCoverage=coverage.getByRole("row").filter({hasText:"Synthetic Workspace Gym"}).getByRole("cell");
  await expect(workspaceCoverage.nth(5)).toHaveText("1");
  await expect(workspaceCoverage.nth(6)).toHaveText("1");
  await guest.getByRole("button",{name:"Search workspace"}).click();
  await expect(guest.getByRole("option",{name:/PolicyShift|OffSecGym/})).toHaveCount(0);
  await guest.getByRole("button",{name:"Close search"}).click();
  await guestNavigation.getByRole("link",{name:"Samples",exact:true}).click();
  await expect(guest.getByRole("heading",{name:"Task samples",exact:true})).toBeVisible();
  const guestProjectFilter=guest.locator('select[name="project"]');
  await expect(guestProjectFilter.locator("option")).toHaveText(["All projects","RewardHack-Gym","Synthetic Workspace Gym"]);
  await guestProjectFilter.selectOption(project);
  await guest.getByRole("button",{name:"Apply filters"}).click();
  await expect(guest).toHaveURL(url=>url.pathname==="/samples/"&&url.searchParams.get("project")===project);
  await guest.reload();
  await expect(guestProjectFilter).toHaveValue(project);
  await guest.goto("/internals/");
  const internals=guest.getByRole("main");
  await expect(internals.getByRole("link",{name:"Synthetic Workspace Gym",exact:true})).toBeVisible();
  await expect(internals.getByRole("link",{name:"PolicyShift",exact:true})).toHaveCount(0);
  await guest.goto(tracePath);
  await assertTraceScenario(guest);
  await guest.goto(`/quality/?project=${project}&dataset=${dataset}&task=toy-task-1&qa=${qaRow.key}`);
  await expect(guest.getByRole("link",{name:"Synthetic reference qualification"})).toBeVisible();
  await guest.goto(kitPath);
  const [guestDownload]=await Promise.all([guest.waitForEvent("download"),guest.getByRole("button",{name:"Download kit (.zip)",exact:true}).click()]);
  const guestArchive=unzipSync(await readFile((await guestDownload.path())!));
  expect(Buffer.from(guestArchive["manifest.json"])).toEqual(indexBytes);
  expect(Buffer.from(guestArchive[sampleFile]).toString("utf8")).toBe("Sample heading\n");

  await member.inject(page);
  await page.goto(`/environment/?project=${project}&env=${encodeURIComponent(environment)}`);
  await page.getByRole("link",{name:/Toy Task 1/}).click();
  await page.getByRole("button",{name:"Explore task anatomy"}).click();
  await expect(page.getByRole("button",{name:"Show task overview"})).toBeVisible();
  const stages=page.getByRole("list",{name:"Task lifecycle stages"});
  await stages.getByRole("button",{name:/Initial environment state/}).click();
  await expect(page.getByText("Sample heading",{exact:true})).toBeVisible();
  await stages.getByRole("button",{name:/Trusted evaluation/}).click();
  await page.getByRole("region",{name:"Linked run selection"}).getByRole("button",{name:"Next page"}).click();
  await page.getByLabel("Linked recorded run").selectOption("toy-run-1");
  await expect(page.getByRole("heading",{name:"Individual run outcome"})).toBeVisible();
  const quality=page.getByRole("link",{name:"Task quality evidence"});
  await expect(quality).toHaveAttribute("href",/dataset=toy-dataset/);
  await quality.click();
  await expect(page.getByRole("heading",{name:"Quality and qualification"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Synthetic reference qualification"})).toBeVisible();
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:900});
   await page.emulateMedia({colorScheme:width===390?"dark":"light",reducedMotion:"reduce"});
   await page.screenshot({path:testInfo.outputPath(`quality-${width}.png`),fullPage:true});
  }
  await page.getByRole("link",{name:"Open reviewer kit"}).click();
  await expect(page.getByRole("heading",{name:"Synthetic formatting kit"})).toBeVisible();
  const table=page.getByRole("table",{name:"Approved kit files"});
  await expect(table.getByRole("row")).toHaveCount(manifest.entries.length+1);
  await expect(table.getByText(/heldout|unapproved|withheld/i)).toHaveCount(0);
  await page.getByRole("button",{name:`Preview ${sampleFile}`}).click();
  await expect(page.getByText("Sample heading",{exact:true})).toBeVisible();
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:`Download ${sampleFile}`}).click()]);
  expect(await readFile((await download.path())!,"utf8")).toBe("Sample heading\n");

  for(const width of [768,1440]){
   await page.setViewportSize({width,height:900});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }

  const timings:{width:number;manifestMs:number;archiveMs:number}[]=[];
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:900});
   await page.emulateMedia({colorScheme:width===390?"dark":"light",reducedMotion:"reduce"});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   await page.screenshot({path:testInfo.outputPath(`kit-${width}.png`),fullPage:true});
   for(let i=0;i<3;i++){
    const opened=performance.now();
    await page.reload();
    await expect(table).toBeVisible();
    const manifestMs=Math.round(performance.now()-opened);
    const started=performance.now();
    const [archive]=await Promise.all([page.waitForEvent("download"),downloadButton.click()]);
    const bytes=await readFile((await archive.path())!);
    await expect(page.getByText("Verified kit saved.")).toBeVisible();
    timings.push({width,manifestMs,archiveMs:Math.round(performance.now()-started)});
    const content=unzipSync(bytes);
    expect(Object.keys(content).sort()).toEqual(["manifest.json","checksums.sha256",...manifest.entries.map((entry:{path:string})=>entry.path)].sort());
    expect(Buffer.from(content["manifest.json"])).toEqual(indexBytes);
    expect(Buffer.from(content[sampleFile]).toString("utf8")).toBe("Sample heading\n");
    if(width===1280&&i===0&&process.env.EXPLORER_TEST_KIT_DOWNLOAD)await archive.saveAs(process.env.EXPLORER_TEST_KIT_DOWNLOAD);
   }
  }
  const timingFile=testInfo.outputPath("loopback-kit-download-ms.json");
  await writeFile(timingFile,JSON.stringify(timings,null,2)+"\n");
  await testInfo.attach("loopback-kit-download-ms",{path:timingFile,contentType:"application/json"});
  await page.getByRole("link",{name:"Reproduce locally",exact:true}).last().click();
  await expect(page.getByRole("heading",{name:"Reproduce locally"})).toBeVisible();
  await expect(page.getByText("Locally verified demo",{exact:true})).toBeVisible();
  await page.goBack();
  await expect(downloadButton).toBeVisible();

  let downloads=0;
  page.on("download",()=>downloads++);
  await page.route(memberRequest,async route=>{
   const response=await route.fetch();
   const body=await response.body();
   body[0]^=1;
   await route.fulfill({response,body});
  });
  await downloadButton.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("The verification failed. No file was saved.");
  await page.unroute(memberRequest);

  let resume=()=>{};
  const delayed=new Promise<void>(done=>{resume=done;});
  await page.route(memberRequest,async route=>{await delayed;await route.continue().catch(()=>{});});
  const inFlight=page.waitForRequest(request=>memberRequest(new URL(request.url()))&&request.method()==="GET");
  try{
   await downloadButton.click();
   await inFlight;
   await page.getByRole("button",{name:"Cancel download"}).click();
   await expect(page.getByText("Download canceled.")).toBeVisible();
  }finally{resume();}
  await page.unroute(memberRequest);

  const signedOut=new Promise<void>(done=>{resume=done;});
  await page.route(memberRequest,async route=>{await signedOut;await route.continue().catch(()=>{});});
  const signingOut=page.waitForRequest(request=>memberRequest(new URL(request.url()))&&request.method()==="GET");
  try{
   await downloadButton.click();
   await signingOut;
   await page.getByRole("button",{name:"Account"}).click();
   await page.getByRole("button",{name:"Sign out"}).click();
   await expect(page.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
  }finally{resume();}
  await page.unroute(memberRequest);
  expect(downloads).toBe(0);
  const newSession=await member.signIn();
  await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:member.key,value:JSON.stringify(newSession)});
  await page.goto(kitPath);
  await expect(downloadButton).toBeVisible();
  await qaPage.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:member.key,value:JSON.stringify(newSession)});

  const qaPath=`/quality/?project=${project}&dataset=${dataset}&task=toy-task-1&qa=${qaRow.key}`;
  await qaPage.goto(qaPath);
  await expect(qaPage.getByRole("link",{name:"Synthetic reference qualification"})).toBeVisible();
  for(const record of [memberRow,qaRow]){
   const {error}=await admin.rpc("explorer_revoke_record",{collection_slug:"arim-labs",record_uuid:record.id});
   expect(error).toBeNull();
   expect((await member.member.storage.from("research-artifacts").download(record.body.objectPath)).error).toBeTruthy();
  }
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(/selected kit is unavailable in this collection/)).toBeVisible();
  await expect(downloadButton).toHaveCount(0);
  await qaPage.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(qaPage.getByRole("heading",{name:"Quality and qualification"})).toBeVisible();
  await expect(qaPage.getByRole("link",{name:"Synthetic reference qualification"})).toHaveCount(0);
 }finally{
  share.revoke();
  await guest.close();
  await other.close();
  await qaPage.close();
  await admin.auth.admin.deleteUser(member.id);
  await admin.auth.admin.deleteUser(unassigned.id);
 }
});
