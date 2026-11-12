// Create source-only import documents. Does not build, save browser work or upload.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash,webcrypto} from 'node:crypto';
import {GAME_LIBRARY} from '../src/game-library-catalog.mjs';
import {createLibraryProject,verifyLibrarySource} from '../src/game-library-core.mjs';
import {serializeProject,parseProject} from '../src/project-state.js';
const output=resolve(process.argv[2]||new URL('../artifacts/library-source-pack/',import.meta.url).pathname);
await mkdir(output,{recursive:true});const records=[];
for(const item of GAME_LIBRARY){
 if(!/^[a-z0-9-]+$/.test(item.id))throw Error('Unsafe catalog ID.');
 const source=await readFile(new URL('../src/'+item.sourcePath.slice(2),import.meta.url),'utf8');await verifyLibrarySource(item.id,source,webcrypto);
 const project=createLibraryProject(item.id,source),text=serializeProject(project);parseProject(text);
 const filename=item.id+'.second-life-project.json';await writeFile(resolve(output,filename),text+'\n');
 records.push({id:item.id,title:item.title,machineId:item.machineId,kind:item.kind,origin:item.origin,sourceSha256:item.sourceSha256,projectSha256:createHash('sha256').update(text+'\n').digest('hex'),filename});
}
const existing=GAME_LIBRARY.filter(x=>x.rightsStatus!=='project-original');
await writeFile(resolve(output,'source-pack-manifest.json'),JSON.stringify({sourceOnly:true,entries:records},null,2)+'\n');
await writeFile(resolve(output,'README.txt'),`${GAME_LIBRARY.length} editable source projects\n\n${existing.length} existing licensed games: ${existing.map(x=>x.title).join(', ')}.\nSeven original examples plus seven native versions of one original Signal Quest game cover all seven devices. This is not ${GAME_LIBRARY.length} distinct historical games.\n\nThe browsing Library UI is not deployed. These documents use the existing workbench source-project import format.\n\n1. Save or export current work before importing anything.\n2. Open Projects / the disk box, then Import project document.\n3. Choose one .second-life-project.json file. If asked to discard work, cancel and save/export it first.\n4. Read README.txt, LICENSE.txt and LICENSING.md. Open main.asm and choose Build & run.\n5. Use the documented controls and exact edit. Rebuild to see the source change.\n6. Choose a new project name before Save. Import does not automatically save or build; a static export cannot know your existing saved names.\n\nEvery project includes its source and item-specific rights/provenance. Compiler/runtime/firmware binaries are not included or relicensed. Keep licence notices with copies.\n\nFresh native/compiler checks run under Node. Browser UI, actual audio playback, real IndexedDB and physical-device acceptance remain separate. The worktree used is a retained November9 baseline with a rebuilt library, not the complete recovered aa275776 checkout.\n`);
console.log(JSON.stringify({output,entries:records.length,existingGames:existing.length}));
