import './style.css';
import {MockupRenderer} from './renderer.js';
import {initialProject,validateProject,svgDocument,objectMarkup,object,preset,newLayer,clone,esc,clamp,uid,BAR_FORMATS,applyBarFormat,migrateBarFormat,migrateAppearance} from './pattern.js';
import {libraryProject} from './library.js';
import {traceProject} from './traces.js';
import {shortlistProject,applyShortlistPreset,shortlistURL} from './shortlist.js';
import {HANDLE_DIRECTIONS,objectBounds,objectCopies,resizeObject,rotateObject} from './transform.js';

const paths={select:'M4 3l13 9-6 1-3 6z',pen:'M4 16l-1 5 5-1L20 8l-4-4z M14 6l4 4',line:'M4 20L20 4',leaf:'M5 20C-1 9 8 1 21 3c0 13-7 20-16 17z M5 20L16 8',ellipse:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',diamond:'M12 2l10 10-10 10L2 12z',rect:'M4 4h16v16H4z',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',hide:'M3 3l18 18 M2 12s4-7 10-7c6 0 10 7 10 7s-4 7-10 7S2 12 2 12',trash:'M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',plus:'M12 4v16 M4 12h16',undo:'M4 9h10a6 6 0 0 1 0 12 M4 9l5-5 M4 9l5 5',redo:'M20 9H10a6 6 0 0 0 0 12 M20 9l-5-5 M20 9l-5 5',upload:'M12 16V3 M7 8l5-5 5 5 M4 16v5h16v-5',download:'M12 3v13 M7 11l5 5 5-5 M4 17v4h16v-4',copy:'M8 8h13v13H8z M16 8V3H3v13h5',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',arrow:'M4 12h16 M14 6l6 6-6 6',reset:'M4 10a8 8 0 1 1 2 9 M4 3v7h7',foil:'M4 3h16v18H4z M4 7l5 3 5-5 6 4 M4 16l5-3 6 5 5-4',sleeve:'M4 8h16v13H4z M4 8l3-5h10l3 5',carton:'M4 5l8-3 8 3v15l-8 3-8-3z M4 5l8 3 8-3 M12 8v15',chocolate:'M5 2h14v20H5z M8 6h8 M8 18h8',close:'M5 5l14 14 M19 5L5 19'};
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.rect}"/></svg>`;
const $=s=>document.querySelector(s);const KEY='19-chocolate-studio-v1';let project=initialProject();let notice='',restoredProject=false;
const manifests=await Promise.allSettled(['./library/traces/manifest.json','./shortlist/manifest.json'].map(async url=>{
  const response=await fetch(url);
  if(!response.ok)throw Error('Preset collection unavailable.');
  return response.json();
}));
let traceEntries=manifests[0].status==='fulfilled'?manifests[0].value:[];
const shortlistEntries=manifests[1].status==='fulfilled'?manifests[1].value:[];
if(!shortlistEntries.length)notice='Mould designs could not load. Reload to try again.';
let shortlistFilter='all';
const requestedMould=new URLSearchParams(location.search).get('mould');
try{const saved=localStorage.getItem(KEY);if(saved){project=validateProject(JSON.parse(saved));restoredProject=true;}}catch{notice='Saved session could not be restored. A fresh project is ready.';}
const requestedFrame=new URLSearchParams(location.search).get('frame');
if(requestedFrame){try{const saved=localStorage.getItem(KEY+'-'+requestedFrame);project=saved?validateProject(JSON.parse(saved)):libraryProject(requestedFrame);}catch{notice='Unknown frame. The saved project is ready.';}}
const requestedTrace=new URLSearchParams(location.search).get('trace');
if(requestedTrace){try{const entry=traceEntries.find(e=>e.id===requestedTrace);if(!entry)throw Error();const raw=new URLSearchParams(location.search).get('raw')==='1',saved=raw?null:localStorage.getItem(KEY+'-'+requestedTrace);project=saved?validateProject(JSON.parse(saved)):applyBarFormat(traceProject(entry,raw),'mfs749');}catch{notice='This source trace could not be loaded.';}}
if(requestedMould){
  const entry=shortlistEntries.find(entry=>entry.id===requestedMould);
  if(entry)project=shortlistProject(entry);
  else notice='That mould design is unavailable. Choose a design below.';
}else if(!restoredProject&&!requestedFrame&&!requestedTrace){
  if(shortlistEntries.length)project=shortlistProject(shortlistEntries.find(entry=>entry.id==='asset-26')||shortlistEntries[0]);
  else if(traceEntries.length)project=applyBarFormat(traceProject(traceEntries[0]),'mfs749');
}
if(migrateBarFormat(project))notice=`Bar updated · ${project.bar.width} × ${project.bar.height} × ${project.bar.thickness} mm.`;
migrateAppearance(project);
let tool='select',stroke=2.4,filled=true,selectedObject=null,selectedLayer=project.layers[0]?.id,workspace='relief',guides=true,view=new URLSearchParams(location.search).get('view')==='mould'?'mould':'chocolate';let history=[],future=[],timer,saveTimer,currentDraw=null,drag=null,previewRevision=0;

document.querySelector('#app').innerHTML=`
 <header class="masthead"><a class="wordmark" href="#" aria-label="19 studio" data-action="home"><span>19</span><i></i><span>studio</span></a><div class="project-title"><input id="project-name" aria-label="Project name" maxlength="100" value="${esc(project.name)}"><span>Chocolate studio</span></div><div class="file-actions"><span id="save-state">On this device</span><button data-action="load-project">Open</button><button data-action="save-project">Save project</button><details class="export-menu"><summary>Export ${icon('download',15)}</summary><div><button data-action="png">PNG mockup <small>2400 px</small></button><button data-action="svg">SVG pattern <small>Millimetres</small></button></div></details></div></header>
 <div class="workbench"><aside class="tools-panel"><div class="panel-title"><h1>Pattern tools</h1><span class="local-dot" title="Runs locally"></span></div><div id="tools"></div><div class="tool-settings"><label class="field-label">Stroke width <span id="stroke-value">${stroke.toFixed(1)} mm</span></label><input aria-label="Drawing stroke width" id="stroke-width" type="range" min="1" max="8" step="0.1" value="${stroke}"><label class="check"><input id="filled-shapes" type="checkbox" checked>Solid shapes</label></div><section><h2>Mirror</h2><div class="mirror-controls"><label><input type="checkbox" id="mirror-x" ${project.symmetry.x?'checked':''}><svg viewBox="0 0 36 24" aria-hidden="true"><path d="M18 1v22" stroke-dasharray="2 2"/><path d="M5 18L13 5v13z M31 18L23 5v13z"/></svg><span>Left / right</span></label><label><input type="checkbox" id="mirror-y" ${project.symmetry.y?'checked':''}><svg viewBox="0 0 36 24" aria-hidden="true"><path d="M2 12h32" stroke-dasharray="2 2"/><path d="M9 4h18l-9 5z M9 20h18l-9-5z"/></svg><span>Top / bottom</span></label></div></section><section><h2>Starting patterns</h2><div id="key-presets" class="key-preset-grid"></div><details class="basic-patterns"><summary>Basic shapes</summary><div id="presets" class="preset-grid"></div></details><button class="full subtle" data-action="generate">Next key variation ${icon('arrow',15)}</button><button class="full subtle" data-action="import-svg">Import SVG ${icon('upload',15)}</button></section><section id="object-inspector"></section><section><h2>Bar dimensions <span>mm</span></h2><div class="dimension-grid">${[['width','Width',20,200],['height','Height',30,300],['thickness','Depth',2,20]].map(([key,label,min,max])=>`<label>${label}<input type="number" data-bar="${key}" min="${min}" max="${max}" step="0.1" value="${project.bar[key]}"></label>`).join('')}</div><label class="field-label">Relief height <span id="relief-label">${project.bar.relief.toFixed(2)} mm</span></label><input aria-label="Relief height" data-bar="relief" type="range" min="0.1" max="2" step="0.05" value="${project.bar.relief}"><label class="field-label">Edge bevel <span id="bevel-label">${project.bar.bevel.toFixed(2)} mm</span></label><input aria-label="Relief edge bevel" data-bar="bevel" type="range" min="0.1" max="1" step="0.05" value="${project.bar.bevel}"><p class="small-note">Shallow relief, continuous face. Dimensions are a design reference for your mould maker.</p></section></aside>
 <main class="workspace"><nav class="workspace-bar"><div class="segmented"><button class="active" data-workspace="relief">Relief editor</button><button data-workspace="packaging">Packaging</button></div><div class="history-tools"><button class="icon-button" data-action="undo" title="Undo (⌘Z)" aria-label="Undo">${icon('undo')}</button><button class="icon-button" data-action="redo" title="Redo (⌘⇧Z)" aria-label="Redo">${icon('redo')}</button><button class="icon-button" data-action="clear" title="Clear pattern" aria-label="Clear pattern">${icon('trash')}</button></div></nav><div class="canvases"><section class="drawing-pane"><div class="pane-caption"><span>Pattern</span><label class="check compact"><input id="guides" type="checkbox" checked>Guides</label></div><div id="drawing-host"><svg id="drawing" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pattern drawing canvas" tabindex="0"><defs><clipPath id="editor-clip"><rect id="clip-rect"/></clipPath></defs><rect id="bar-face" fill="#fbfbf8" stroke="#c4c7bc" stroke-width=".14"/><g id="pattern-shapes" clip-path="url(#editor-clip)"></g><g id="drawing-guides" pointer-events="none"></g><g id="transform-controls" aria-hidden="true"></g></svg></div><div class="pane-footer"><span id="drawing-size"></span><span id="shape-count"></span></div></section><section class="preview-pane"><div class="pane-caption"><div class="segmented small"><button data-view="chocolate" class="active">Chocolate</button><button data-view="mould">Mould</button></div><button class="icon-button" data-action="front" aria-label="Front view" title="Front view">${icon('rect',15)}</button></div><div id="preview"><div class="loading">Preparing model…</div></div><div class="preview-controls"><button data-action="camera">${icon('reset',14)} Reset view</button><span>Drag to orbit · Scroll to zoom</span></div></section></div><div class="scene-bar"><label>Background <input type="color" id="scene-bg" value="${project.scene.background}" aria-label="Scene background"></label><label>Light <input id="light" type="range" min="0.5" max="2" step="0.05" value="${project.scene.light}" aria-label="Studio light intensity"></label><label class="explode-field">Separate layers <input id="explode" type="range" min="0" max="1" step="0.01" value="${project.scene.explode}" aria-label="Separate packaging layers"></label><label class="check"><input id="shadow" type="checkbox" ${project.scene.shadow?'checked':''}>Shadow</label></div></main>
 <aside class="inspector-panel"><div class="panel-title"><h2>Layers</h2><span id="visible-count"></span></div><div id="layer-list"></div><div class="add-layer"><select id="new-layer-type" aria-label="New layer type"><option value="sleeve">Inner sleeve</option><option value="foil">Foil</option><option value="carton">Outer packaging</option><option value="chocolate">Chocolate</option></select><button class="icon-button" data-action="add-layer" aria-label="Add layer">${icon('plus')}</button></div><div class="assembly-actions"><button data-action="bare">Bare bar</button><button data-action="wrapped">Wrapped</button></div><section id="layer-inspector"></section><details class="pattern-layers" open><summary>Pattern objects <span id="object-count"></span></summary><div id="object-list"></div></details><section class="help"><h2>At your fingertips</h2><p>Select a pattern and drag inside its box to move it. Drag a square handle to resize; the round handle rotates. Reveal a packaging layer to wrap the bar.</p><a href="./guide.html" target="_blank" rel="noopener">Guide & shortcuts ${icon('arrow',13)}</a></section></aside></div><footer class="statusbar"><span id="status" role="status" aria-live="polite">${notice||'Ready'}</span><span id="surface-status">Continuous relief · No portion grid</span><span>19 / Chocolate studio</span></footer><input type="file" id="svg-file" accept=".svg,image/svg+xml" hidden><input type="file" id="art-file" accept="image/png,image/jpeg,image/webp" hidden><input type="file" id="project-file" accept=".json,application/json" hidden>`;

const shortlistSection=document.createElement('section');
shortlistSection.className='shortlist-section';
shortlistSection.innerHTML=`<div class="panel-title"><h2>Mould designs</h2><span>${shortlistEntries.length}</span></div><div class="shortlist-filters" role="group" aria-label="Filter mould designs"><button data-shortlist-filter="all">All</button><button data-shortlist-filter="mfs749">Rectangle</button><button data-shortlist-filter="square">Square</button></div><button class="full subtle shortlist-share" data-action="share-preset">Copy design link ${icon('copy',14)}</button><input id="design-link" aria-label="Design preview link" readonly hidden><div id="shortlist-presets" class="shortlist-grid"></div>`;
$('.tools-panel').prepend(shortlistSection);

function renderShortlist(){
  const entries=shortlistEntries.filter(entry=>shortlistFilter==='all'||entry.format===shortlistFilter);
  const ordered=[...entries].sort((a,b)=>Number(b.id==='asset-26')-Number(a.id==='asset-26'));
  $('#shortlist-presets').innerHTML=ordered.map(entry=>{
    const active=project.shortlistId===entry.id&&project.bar.width===entry.width&&project.bar.height===entry.height;
    return `<button data-shortlist="${entry.id}" class="${active?'active':''}" aria-pressed="${active}" aria-label="Preview ${entry.number} ${esc(entry.name)}"><img src="./shortlist/${entry.thumbnail}" alt="" width="85" height="85"><span>${entry.number} · ${esc(entry.name)}</span><small>${entry.width} × ${entry.height} mm</small></button>`;
  }).join('');
  document.querySelectorAll('[data-shortlist-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.shortlistFilter===shortlistFilter)));
  $('[data-action="share-preset"]').disabled=!shortlistEntries.some(entry=>entry.id===project.shortlistId);
}
function loadShortlist(id){
  const entry=shortlistEntries.find(entry=>entry.id===id);
  if(!entry)return;
  checkpoint();
  applyShortlistPreset(project,entry);
  selectedObject=null;
  selectedLayer=project.layers.find(layer=>layer.type==='chocolate')?.id;
  tool='select';workspace='relief';view='chocolate';
  $('.workspace').dataset.mode=workspace;
  document.querySelectorAll('[data-workspace]').forEach(button=>button.classList.toggle('active',button.dataset.workspace===workspace));
  document.querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===view));
  if(renderer){renderer.mode=view;renderer.host.dataset.ready='false';}
  $('#design-link').hidden=true;
  syncUI();changed(false);renderer?.resetCamera();
  status(`${entry.number} · ${entry.name} · ${entry.width} × ${entry.height} × ${project.bar.thickness} mm.`);
}

function status(msg){$('#status').textContent=msg;}
function checkpoint(){history.push(clone(project));if(history.length>45)history.shift();future=[];updateHistory();}
function updateHistory(){$('[data-action="undo"]').disabled=!history.length;$('[data-action="redo"]').disabled=!future.length;}
function persist(){clearTimeout(saveTimer);$('#save-state').textContent='Saving…';saveTimer=setTimeout(()=>{try{localStorage.setItem(project.shortlistId?KEY:requestedTrace?KEY+'-'+requestedTrace:requestedFrame?KEY+'-'+requestedFrame:KEY,JSON.stringify(project));$('#save-state').textContent='Saved on this device';}catch{$('#save-state').textContent='Save project to keep changes';status('Browser storage is full. Use Save project to keep your artwork.');}},400);}
let renderer;
try{renderer=new MockupRenderer($('#preview'),status);renderer.mode=view;}catch{ $('#preview').innerHTML='<div class="render-error">3D needs WebGL. Enable graphics acceleration in your browser, then reload. The pattern editor and project exports still work.</div>';status('3D is unavailable in this browser.');}
function scheduleModel(){
  clearTimeout(timer);
  const revision=++previewRevision;
  timer=setTimeout(async()=>{
    if(!renderer)return;
    await renderer.update(clone(project));
    if(revision!==previewRevision)return;
    const count=shortlistEntries.find(entry=>entry.id===project.shortlistId)?.portionCount;
    $('#surface-status').textContent=view==='mould'?'Inverse cavity preview · Custom tooling'
      :count?`${count} offset tiles · Engraved face`:'Continuous relief · No portion grid';
  },100);
}
function changed(repaint=true){renderBarFormats();if(repaint){renderDrawing();renderObjectList();}scheduleModel();persist();}
function renderTools(){const names={select:'Select',freehand:'Draw',line:'Line',leaf:'Leaf',ellipse:'Ellipse',diamond:'Diamond',rect:'Rectangle',erase:'Erase'};$('#tools').innerHTML=Object.entries(names).map(([id,label])=>`<button class="tool ${tool===id?'active':''}" data-tool="${id}" title="${label}">${icon(id==='freehand'?'pen':id==='erase'?'trash':id)}<span>${label}</span></button>`).join('');$('#drawing').dataset.tool=tool;renderSelection();}
function renderPresets(){renderShortlist();$('#key-presets').innerHTML=traceEntries.map(entry=>`<button data-key-preset="${entry.id}" class="${project.traceId===entry.id?'active':''}" aria-label="Load ${esc(entry.name)}" aria-pressed="${project.traceId===entry.id}"><img src="./library/traces/${entry.id}-relief.svg" alt="" width="56" height="112"><span>${esc(entry.name.replace(' drawing','').replace('Catalogue ',''))}</span></button>`).join('');$('#presets').innerHTML=['door','botanical','sun','blank'].map(name=>{const p={...initialProject(),objects:preset(name)};return `<button data-preset="${name}" title="Load ${name} pattern"><span>${svgDocument(p).replace('width="49.8mm" height="99mm"','width="38" height="74"')}</span>${name==='door'?'Doorway':name[0].toUpperCase()+name.slice(1)}</button>`;}).join('');}
function loadKeyVariation(id){const entry=traceEntries.find(e=>e.id===id);if(!entry)return;checkpoint();const starter=traceProject(entry),factor=Math.min(project.bar.width/60,project.bar.height/120);project.objects=starter.objects.map(o=>({...o,x:project.bar.width/2+(o.x-30)*factor,y:project.bar.height/2+(o.y-60)*factor,scale:o.scale*factor}));project.name=starter.name;delete project.shortlistId;project.traceId=id;project.sourceId=entry.source;project.sourceMode=starter.sourceMode;project.bar.relief=starter.bar.relief;project.bar.bevel=starter.bar.bevel;selectedObject=null;syncUI();changed();status(`${entry.name} loaded. Undo restores your previous pattern.`);}
function renderDrawing(){const {width:w,height:h}=project.bar,svg=$('#drawing');svg.setAttribute('viewBox',`-4 -4 ${w+8} ${h+8}`);svg.style.aspectRatio=`${w+8}/${h+8}`;for(const sel of ['#bar-face','#clip-rect']){const el=$(sel);el.setAttribute('width',w);el.setAttribute('height',h);el.setAttribute('rx',1);}
  $('#pattern-shapes').innerHTML=project.objects.map(o=>objectMarkup(o,w,h,true,selectedObject)).join('');$('#drawing-guides').innerHTML=guides?`<path d="M ${w/2} -3 v ${h+6} M -3 ${h/2} h ${w+6}" fill="none" stroke="#9ea88c" stroke-width=".12" stroke-dasharray=".6 .7"/><path d="M 0 -2 h ${w} M -2 0 v ${h}" stroke="#9fa497" stroke-width=".14"/><path d="M 0 -3 v 2 M ${w} -3 v 2 M -3 0 h 2 M -3 ${h} h 2" stroke="#9fa497" stroke-width=".14"/>`:'';
  $('#drawing-size').textContent=`${w} × ${h} mm`;$('#shape-count').textContent=`${project.objects.filter(o=>o.visible).length} forms`;$('#object-count').textContent=project.objects.length;renderSelection();}
function renderSelection(){
  const host=$('#transform-controls'),o=project.objects.find(o=>o.id===selectedObject);
  if(!host)return;if(!o||!o.visible||tool!=='select'){host.innerHTML='';return;}
  const b=objectBounds(o),matrix=$('#drawing').getScreenCTM(),pixelsPerMM=matrix?Math.hypot(matrix.a,matrix.b):3;
  const unit=1/(Math.max(.1,pixelsPerMM)*o.scale),size=9*unit,rotationY=b.y-18*unit;
  const names={nw:'top left',n:'top',ne:'top right',e:'right',se:'bottom right',s:'bottom',sw:'bottom left',w:'left'};
  host.innerHTML=objectCopies(o).map((copy,index)=>`<g data-transform-copy="${index}" transform="translate(${copy.sx<0?project.bar.width:0} ${copy.sy<0?project.bar.height:0}) scale(${copy.sx} ${copy.sy})"><g transform="translate(${o.x} ${o.y}) rotate(${o.rotation}) scale(${o.scale})"><rect class="transform-box" data-transform-move="${o.id}" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}"><title>Drag to move pattern</title></rect><path class="transform-stem" d="M ${b.x+b.width/2} ${b.y} V ${rotationY}"/>${Object.entries(HANDLE_DIRECTIONS).map(([handle,[dx,dy]])=>`<rect class="transform-handle transform-${handle}" data-transform-handle="${handle}" x="${b.x+b.width/2+dx*b.width/2-size/2}" y="${b.y+b.height/2+dy*b.height/2-size/2}" width="${size}" height="${size}"><title>Resize ${names[handle]}</title></rect>`).join('')}<circle class="transform-handle transform-rotate" data-transform-handle="rotate" cx="${b.x+b.width/2}" cy="${rotationY}" r="${size/2}"><title>Rotate pattern · Shift snaps to 15°</title></circle></g></g>`).join('');
}
new ResizeObserver(()=>renderSelection()).observe($('#drawing-host'));
function renderObjectList(){$('#object-list').innerHTML=project.objects.length?project.objects.map(o=>`<div class="object-row ${selectedObject===o.id?'selected':''}"><button class="object-name" data-select-object="${o.id}">${icon(o.type==='flower'?'ellipse':o.type==='frame'?'rect':o.type,13)}<span>${esc(o.name)}</span></button><button class="icon-button" data-object-visible="${o.id}" aria-label="${o.visible?'Hide':'Show'} ${esc(o.name)}">${icon(o.visible?'eye':'hide',14)}</button></div>`).join(''):'<p class="empty-hint">Draw a form or import an SVG to begin.</p>';}
function range(key,label,value,min,max,step,scope='obj',unit=''){return `<label class="field-label">${label}<span data-readout="${scope}-${key}">${Number(value).toFixed(step<1?2:0)}${unit}</span></label><input aria-label="${label}" data-${scope}="${key}" type="range" value="${value}" min="${min}" max="${max}" step="${step}">`;}
function renderObjectInspector(){const o=project.objects.find(o=>o.id===selectedObject);$('#object-inspector').innerHTML=o?`<div class="section-heading"><h2>Selected form</h2><div><button data-action="duplicate-object" class="icon-button" aria-label="Duplicate form" title="Duplicate form">${icon('copy',15)}</button><button data-action="delete-object" class="icon-button" aria-label="Delete form" title="Delete form">${icon('trash',15)}</button></div></div><input class="object-title" data-obj="name" aria-label="Form name" value="${esc(o.name)}" maxlength="70"><div class="dimension-grid two">${[['x','X'],['y','Y'],...(['freehand','line'].includes(o.type)?[]:[['w','Width'],['h','Height']])].map(([key,label])=>`<label>${label}<input data-obj="${key}" type="number" aria-label="Form ${label}" step="0.1" value="${Math.round(o[key]*10)/10}" min="${key==='w'||key==='h'?.5:-300}" max="300"></label>`).join('')}</div>${range('rotation','Rotation',o.rotation,-180,180,1,'obj','°')}${range('scale','Scale',o.scale,.05,20,.05)}${range('stroke','Stroke',o.stroke,1,8,.1,'obj',' mm')}<label class="check"><input data-obj="mirrorX" type="checkbox" ${o.mirrorX?'checked':''}>Mirror left / right</label><label class="check"><input data-obj="mirrorY" type="checkbox" ${o.mirrorY?'checked':''}>Mirror top / bottom</label>`:'<h2>Selected form</h2><p class="small-note">Select a form, then drag inside its box to move it. Drag a handle to resize or rotate.</p>';}
function renderLayerList(){$('#layer-list').innerHTML=[...project.layers].reverse().map(l=>`<div class="layer-row ${l.id===selectedLayer?'selected':''}"><button class="layer-name" data-select-layer="${l.id}"><span class="material-swatch" style="background:${l.color}">${icon(l.type,16)}</span><span>${esc(l.name)}<small>${l.type==='chocolate'?'Continuous bar':'Full cover'}</small></span></button><button class="icon-button" data-layer-visible="${l.id}" aria-label="${l.visible?'Hide':'Show'} ${esc(l.name)}" title="${l.visible?'Hide':'Show'} layer">${icon(l.visible?'eye':'hide',16)}</button></div>`).join('');$('#visible-count').textContent=`${project.layers.filter(l=>l.visible).length} / ${project.layers.length}`;}
function renderLayerInspector(){const l=project.layers.find(l=>l.id===selectedLayer);if(!l){$('#layer-inspector').innerHTML='<p class="empty-hint">Select or add a layer.</p>';return;}
  $('#layer-inspector').innerHTML=`<div class="section-heading"><h2>Layer properties</h2><div><button data-action="layer-up" class="icon-button" aria-label="Move layer outward" title="Move outward">${icon('up',14)}</button><button data-action="layer-down" class="icon-button" aria-label="Move layer inward" title="Move inward">${icon('down',14)}</button><button data-action="delete-layer" class="icon-button" aria-label="Remove layer" title="Remove layer">${icon('trash',14)}</button></div></div><input class="object-title" data-layer="name" value="${esc(l.name)}" aria-label="Layer name" maxlength="70"><label class="color-row">Material colour<input data-layer="color" type="color" value="${l.color}" aria-label="Material colour"></label>${range('roughness','Roughness',l.roughness,.05,1,.05,'layer')}${l.type!=='chocolate'?`<div class="artwork-head"><h2>Artwork</h2>${l.artwork?'<button data-action="remove-artwork" class="text-button">Remove</button>':''}</div><button data-action="upload-artwork" class="upload-button">${icon('upload',17)}${l.artwork?'Replace artwork':'Upload artwork'}<small>PNG, JPG or WebP</small></button>${l.artwork?`${range('artScale','Artwork scale',l.artScale,.25,4,.05,'layer')}${range('artX','Artwork X',l.artX,-100,100,1,'layer','%')}${range('artY','Artwork Y',l.artY,-100,100,1,'layer','%')}${range('artRotation','Artwork rotation',l.artRotation,-180,180,1,'layer','°')}`:''}`:'<p class="small-note">Relief comes from the pattern canvas. Set its height and bevel in Bar dimensions.</p>'}`;
  const i=project.layers.indexOf(l);$('[data-action="layer-up"]').disabled=i===project.layers.length-1;$('[data-action="layer-down"]').disabled=i===0;}
function renderBarFormats(){for(const el of document.querySelectorAll('[data-bar-format]')){const dimensions=BAR_FORMATS[el.dataset.barFormat],active=Object.entries(dimensions).every(([key,value])=>Math.abs(project.bar[key]-value)<.001);el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));}}
function syncUI(){renderBarFormats();renderPresets();renderDrawing();renderTools();renderObjectList();renderObjectInspector();renderLayerList();renderLayerInspector();updateHistory();$('#project-name').value=project.name;for(const el of document.querySelectorAll('[data-bar]'))el.value=project.bar[el.dataset.bar];$('#relief-label').textContent=project.bar.relief.toFixed(2)+' mm';$('#bevel-label').textContent=project.bar.bevel.toFixed(2)+' mm';$('#mirror-x').checked=project.symmetry.x;$('#mirror-y').checked=project.symmetry.y;$('#scene-bg').value=project.scene.background;$('#explode').value=project.scene.explode;$('#light').value=project.scene.light;$('#shadow').checked=project.scene.shadow;}
function selectObject(id){selectedObject=id;renderDrawing();renderObjectInspector();renderObjectList();}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
const filename=()=>project.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'chocolate';

document.addEventListener('click',async e=>{
  const el=e.target.closest('button,a,summary');if(!el)return;
  if(el.dataset.shortlist){loadShortlist(el.dataset.shortlist);return;}
  if(el.dataset.shortlistFilter){shortlistFilter=el.dataset.shortlistFilter;renderShortlist();return;}
  if(el.dataset.tool){tool=el.dataset.tool;renderTools();return;}
  if(el.dataset.barFormat){if(el.getAttribute('aria-pressed')==='true')return;checkpoint();applyBarFormat(project,el.dataset.barFormat);selectedObject=null;syncUI();changed(false);renderer?.resetCamera();status(`${el.dataset.barFormat==='mfs749'?'No. 749 footprint':'Square bar'} · ${project.bar.width} × ${project.bar.height} × ${project.bar.thickness} mm.`);return;}
  if(el.dataset.keyPreset){loadKeyVariation(el.dataset.keyPreset);return;}
  if(el.dataset.preset){checkpoint();delete project.shortlistId;delete project.traceId;delete project.sourceId;delete project.sourceMode;project.objects=preset(el.dataset.preset,project.bar.width,project.bar.height);selectedObject=null;syncUI();changed();status('Starting pattern loaded. Undo restores your previous work.');return;}
  if(el.dataset.selectObject){tool='select';renderTools();selectObject(el.dataset.selectObject);return;}
  if(el.dataset.objectVisible){checkpoint();const o=project.objects.find(o=>o.id===el.dataset.objectVisible);o.visible=!o.visible;changed();return;}
  if(el.dataset.selectLayer){selectedLayer=el.dataset.selectLayer;renderLayerList();renderLayerInspector();return;}
  if(el.dataset.layerVisible){checkpoint();const l=project.layers.find(l=>l.id===el.dataset.layerVisible);l.visible=!l.visible;renderLayerList();changed(false);return;}
  if(el.dataset.workspace){workspace=el.dataset.workspace;$('.workspace').dataset.mode=workspace;document.querySelectorAll('[data-workspace]').forEach(b=>b.classList.toggle('active',b.dataset.workspace===workspace));renderer?.resize();renderer?.resetCamera();return;}
  if(el.dataset.view){view=el.dataset.view;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));if(renderer)renderer.mode=view;scheduleModel();return;}
  const action=el.dataset.action;if(!action)return;e.preventDefault();
  try{
    if(action==='home')return;
    if(action==='share-preset'){
      const url=shortlistURL(location.href,project.shortlistId);
      try{await navigator.clipboard.writeText(url);status('Design preview link copied.');}
      catch{const field=$('#design-link');field.value=url;field.hidden=false;field.focus();field.select();status('Copy the selected design preview link.');}
    }

    if(action==='undo'&&history.length){future.push(clone(project));project=history.pop();if(!project.objects.some(o=>o.id===selectedObject))selectedObject=null;selectedLayer=project.layers[0]?.id;syncUI();changed(false);status('Undone.');}
    if(action==='redo'&&future.length){history.push(clone(project));project=future.pop();if(!project.objects.some(o=>o.id===selectedObject))selectedObject=null;selectedLayer=project.layers[0]?.id;syncUI();changed(false);status('Redone.');}
    if(action==='clear'){checkpoint();project.objects=[];selectObject(null);changed();status('Pattern cleared. Undo restores it.');}
    if(action==='generate'){const index=traceEntries.findIndex(e=>e.id===project.traceId);if(traceEntries.length)loadKeyVariation(traceEntries[(index+1)%traceEntries.length].id);else status('Key variations could not load. Reload to try again.');}
    if(action==='import-svg')$('#svg-file').click();
    if(action==='load-project')$('#project-file').click();
    if(action==='save-project'){download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),filename()+'.chocolate.json');status('Editable project saved with embedded artwork.');}
    if(action==='svg'){download(new Blob([svgDocument(project)],{type:'image/svg+xml'}),filename()+'-relief.svg');status('Pattern exported in millimetres.');$('details.export-menu').open=false;}
    if(action==='png'){if(!renderer)throw Error('Enable WebGL to export a 3D mockup.');el.disabled=true;el.textContent='Rendering…';await renderer.update(clone(project));const blob=await renderer.exportPNG();download(blob,filename()+'-mockup.png');el.innerHTML='PNG mockup <small>2400 px</small>';el.disabled=false;$('details.export-menu').open=false;status('2400 px PNG exported.');}
    if(action==='camera')renderer?.resetCamera();
    if(action==='front')renderer?.resetCamera('front');
    if(action==='delete-object'&&selectedObject){checkpoint();project.objects=project.objects.filter(o=>o.id!==selectedObject);selectObject(null);changed();}
    if(action==='duplicate-object'&&selectedObject){checkpoint();const o=clone(project.objects.find(o=>o.id===selectedObject));o.id=uid();o.x+=3;o.y+=3;o.name+=' copy';project.objects.push(o);selectObject(o.id);changed();}
    if(action==='add-layer'){if(project.layers.length>=16)throw Error('The project supports up to 16 packaging layers.');const type=$('#new-layer-type').value;if(type==='chocolate'&&project.layers.some(l=>l.type==='chocolate'))throw Error('There is already a chocolate layer.');checkpoint();const l=newLayer(type);project.layers.push(l);selectedLayer=l.id;renderLayerList();renderLayerInspector();changed(false);}
    if(action==='delete-layer'){checkpoint();project.layers=project.layers.filter(l=>l.id!==selectedLayer);selectedLayer=project.layers.at(-1)?.id;renderLayerList();renderLayerInspector();changed(false);}
    if(action==='layer-up'||action==='layer-down'){const i=project.layers.findIndex(l=>l.id===selectedLayer),j=i+(action==='layer-up'?1:-1);if(j>=0&&j<project.layers.length){checkpoint();[project.layers[i],project.layers[j]]=[project.layers[j],project.layers[i]];renderLayerList();renderLayerInspector();changed(false);}}
    if(action==='bare'||action==='wrapped'){checkpoint();project.layers.forEach(l=>{l.visible=action==='bare'?l.type==='chocolate':l.type!=='carton';l.coverage=100;l.offset=0;});project.scene.explode=0;$('#explode').value=0;view='chocolate';if(renderer)renderer.mode=view;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));renderLayerList();changed(false);status(action==='bare'?'Chocolate revealed.':'Full-cover foil and inner sleeve revealed.');}
    if(action==='upload-artwork'){$('#art-file').click();}
    if(action==='remove-artwork'){checkpoint();project.layers.find(l=>l.id===selectedLayer).artwork=null;renderLayerInspector();changed(false);}
  }catch(error){status(error.message);if(action==='png'){el.innerHTML='PNG mockup <small>2400 px</small>';el.disabled=false;}}
});

// One undo checkpoint per inspector gesture; sliders keep their DOM node while dragging.
document.addEventListener('focusin',e=>{if(e.target.matches('[data-bar],[data-obj],[data-layer],#project-name,#scene-bg,#light,#explode'))e.target._before=clone(project);});
document.addEventListener('pointerdown',e=>{if(e.target.matches('input[type="range"],input[type="color"]'))e.target._before=clone(project);});
function commitInput(el){if(el._before){history.push(el._before);if(history.length>45)history.shift();future=[];el._before=null;updateHistory();}}
document.addEventListener('input',e=>{const el=e.target;let needs=false;
  if(el.id==='stroke-width'){stroke=Number(el.value);$('#stroke-value').textContent=stroke.toFixed(1)+' mm';}
  if(el.dataset.bar){const key=el.dataset.bar;if(!el.value)return;project.bar[key]=clamp(el.value,Number(el.min),Number(el.max));if(key==='relief'||key==='bevel')$('#'+key+'-label').textContent=project.bar[key].toFixed(2)+' mm';needs=true;}
  for(const scope of ['obj','layer']){const key=el.dataset[scope];if(!key)continue;const target=scope==='obj'?project.objects.find(o=>o.id===selectedObject):project.layers.find(l=>l.id===selectedLayer);if(!target)continue;target[key]=el.type==='checkbox'?el.checked:el.type==='number'||el.type==='range'?clamp(el.value,Number(el.min),Number(el.max)):el.value;const readout=$(`[data-readout="${scope}-${key}"]`);if(readout)readout.textContent=Number(target[key]).toFixed(Number(el.step)<1?2:0)+(key==='coverage'||key==='artX'||key==='artY'?'%':key==='rotation'||key==='artRotation'?'°':key==='stroke'||key==='offset'?' mm':'');needs=true;}
  if(el.id==='project-name'){project.name=el.value;persist();}
  if(['scene-bg','light','explode'].includes(el.id)){project.scene[{'scene-bg':'background',light:'light',explode:'explode'}[el.id]]=el.id==='scene-bg'?el.value:Number(el.value);needs=true;}
  if(needs)changed();
});
document.addEventListener('change',e=>{const el=e.target;
  if(el.id==='filled-shapes')filled=el.checked;
  if(el.id==='guides'){guides=el.checked;renderDrawing();}
  if(el.id==='mirror-x'||el.id==='mirror-y'){checkpoint();project.symmetry[el.id==='mirror-x'?'x':'y']=el.checked;persist();}
  if(el.id==='shadow'){checkpoint();project.scene.shadow=el.checked;changed(false);}
  if(el.matches('[data-bar],[data-obj],[data-layer],#project-name,#scene-bg,#light,#explode')){commitInput(el);renderLayerList();if(el.dataset.bar){el.value=project.bar[el.dataset.bar];renderer?.resetCamera();}}
});

function pointerPoint(e){const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform($('#drawing').getScreenCTM().inverse());return [pt.x,pt.y];}
$('#drawing').addEventListener('pointerdown',e=>{
  if(e.button!==0)return;e.preventDefault();const [x,y]=pointerPoint(e),handle=e.target.closest('[data-transform-handle]'),move=e.target.closest('[data-transform-move]');
  $('#drawing').focus({preventScroll:true});
  if(tool==='select'&&handle){
    const o=project.objects.find(o=>o.id===selectedObject);if(!o)return;
    const copy=objectCopies(o)[Number(handle.closest('[data-transform-copy]').dataset.transformCopy)];
    drag={id:o.id,kind:handle.dataset.transformHandle==='rotate'?'rotate':'resize',handle:handle.dataset.transformHandle,start:[x,y],original:clone(o),copy};
    $('#drawing').setPointerCapture(e.pointerId);return;
  }
  const hit=move?.dataset.transformMove||e.target.closest('[data-object]')?.dataset.object;
  if(!move&&(x<0||y<0||x>project.bar.width||y>project.bar.height))return;
  if(tool==='erase'){if(hit){checkpoint();project.objects=project.objects.filter(o=>o.id!==hit);if(selectedObject===hit)selectObject(null);changed();}return;}
  if(tool==='select'){
    const copyIndex=move?Number(move.closest('[data-transform-copy]').dataset.transformCopy):null;
    selectObject(hit||null);if(!hit)return;
    const o=project.objects.find(o=>o.id===hit),copies=objectCopies(o);
    const copy=copyIndex!==null?copies[copyIndex]:copies.sort((a,b)=>Math.hypot((a.sx<0?project.bar.width-o.x:o.x)-x,(a.sy<0?project.bar.height-o.y:o.y)-y)-Math.hypot((b.sx<0?project.bar.width-o.x:o.x)-x,(b.sy<0?project.bar.height-o.y:o.y)-y))[0];
    drag={id:hit,kind:'move',start:[x,y],ox:o.x,oy:o.y,...copy};
  }else{
    if(project.objects.length>=300){status('Use fewer than 300 forms per project.');return;}checkpoint();const o=object(tool,x,y,{stroke,filled,mirrorX:project.symmetry.x,mirrorY:project.symmetry.y,w:.5,h:.5});if(tool==='freehand'||tool==='line')o.points=[[0,0],[.01,.01]];project.objects.push(o);currentDraw={id:o.id,start:[x,y]};selectedObject=o.id;renderDrawing();
  }
  $('#drawing').setPointerCapture(e.pointerId);
});
$('#drawing').addEventListener('pointermove',e=>{if(!currentDraw&&!drag)return;const [x,y]=pointerPoint(e);
  if(drag){const o=project.objects.find(o=>o.id===drag.id);if(!o)return;if(!drag.started){if(Math.hypot(x-drag.start[0],y-drag.start[1])<.05)return;checkpoint();drag.started=true;}
    if(drag.kind==='resize')Object.assign(o,resizeObject(drag.original,drag.handle,[x,y],drag.copy,project.bar));
    else if(drag.kind==='rotate')Object.assign(o,rotateObject(drag.original,drag.start,[x,y],drag.copy,project.bar,e.shiftKey));
    else{o.x=clamp(drag.ox+(x-drag.start[0])*drag.sx,-project.bar.width,project.bar.width*2);o.y=clamp(drag.oy+(y-drag.start[1])*drag.sy,-project.bar.height,project.bar.height*2);}
  }
  if(currentDraw){const o=project.objects.find(o=>o.id===currentDraw.id),[sx,sy]=currentDraw.start;
    if(o.type==='freehand'){const p=[x-sx,y-sy],last=o.points.at(-1);if(Math.hypot(p[0]-last[0],p[1]-last[1])>.18&&o.points.length<5000)o.points.push(p);const xs=o.points.map(p=>p[0]),ys=o.points.map(p=>p[1]);o.w=Math.max(.5,Math.max(...xs)-Math.min(...xs));o.h=Math.max(.5,Math.max(...ys)-Math.min(...ys));}
    else if(o.type==='line'){o.points=[[0,0],[x-sx,y-sy]];o.w=Math.max(.5,Math.abs(x-sx));o.h=Math.max(.5,Math.abs(y-sy));}
    else{o.x=(sx+x)/2;o.y=(sy+y)/2;o.w=Math.max(.5,Math.abs(x-sx));o.h=Math.max(.5,Math.abs(y-sy));}
  }renderDrawing();scheduleModel();
});
function endDraw(){if(!currentDraw&&!drag)return;const action=drag?.kind,didChange=!!currentDraw||drag?.started;currentDraw=null;drag=null;if(!didChange)return;renderObjectInspector();renderObjectList();changed();status(action==='resize'?'Pattern resized.':action==='rotate'?'Pattern rotated.':action==='move'?'Pattern moved.':'Relief updated.');}
$('#drawing').addEventListener('pointerup',endDraw);$('#drawing').addEventListener('pointercancel',endDraw);
window.addEventListener('pointerup',endDraw);$('#drawing').addEventListener('lostpointercapture',endDraw);window.addEventListener('blur',endDraw);
document.addEventListener('keydown',e=>{if(e.target.matches('input,textarea,select'))return;if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(`[data-action="${e.shiftKey?'redo':'undo'}"]`).click();}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();$('[data-action="delete-object"]')?.click();}else if(e.key==='Escape'){selectObject(null);}else if(e.key==='v'||e.key==='b'){tool=e.key==='v'?'select':'freehand';renderTools();}else if(e.key.startsWith('Arrow')&&selectedObject){e.preventDefault();checkpoint();const o=project.objects.find(o=>o.id===selectedObject),step=e.shiftKey?1:.1;if(e.key==='ArrowLeft')o.x-=step;if(e.key==='ArrowRight')o.x+=step;if(e.key==='ArrowUp')o.y-=step;if(e.key==='ArrowDown')o.y+=step;renderObjectInspector();changed();}});

// SVG is restricted to vector geometry. Active content, links, fonts, CSS and external resources are discarded.
export function sanitizeSVG(text){
  if(text.length>1500000)throw Error('Choose an SVG smaller than 1.5 MB.');const xml=new DOMParser().parseFromString(text,'image/svg+xml');if(xml.querySelector('parsererror')||xml.documentElement.localName!=='svg')throw Error('This file is not a valid SVG.');
  const allowed=new Set(['svg','g','path','rect','circle','ellipse','line','polyline','polygon']);const attrs=new Set(['d','x','y','x1','y1','x2','y2','width','height','rx','ry','cx','cy','r','points','transform','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','fill-rule','viewBox','opacity','fill-opacity','stroke-opacity']);let count=0;
  function clean(node){if(++count>5000)throw Error('SVG contains too many elements.');for(const child of [...node.children]){if(!allowed.has(child.localName)){child.remove();continue;}clean(child);}const style=node.getAttribute('style')||'';for(const attr of [...node.attributes]){if(!attrs.has(attr.name)||/url\s*\(|javascript|data:|https?:/i.test(attr.value))node.removeAttribute(attr.name);}for(const prop of ['fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','fill-rule']){const value=style.split(';').map(s=>s.split(':').map(x=>x.trim())).find(s=>s[0]===prop)?.[1];if(value&&!/url|javascript|data:|https?:/i.test(value))node.setAttribute(prop,value);}for(const prop of ['fill','stroke']){if(node.hasAttribute(prop)&&node.getAttribute(prop)!=='none')node.setAttribute(prop,'currentColor');}}
  clean(xml.documentElement);const root=xml.documentElement;const vb=(root.getAttribute('viewBox')||`0 0 ${parseFloat(root.getAttribute('width'))||100} ${parseFloat(root.getAttribute('height'))||100}`).trim().split(/[\s,]+/).map(Number);if(vb.length!==4||vb.some(v=>!Number.isFinite(v))||vb[2]<=0||vb[3]<=0)throw Error('SVG needs a valid viewBox.');if(!root.querySelector('path,rect,circle,ellipse,line,polyline,polygon'))throw Error('SVG contains no supported vector paths. Convert text and linked symbols to outlines first.');const inherited=[...root.attributes].filter(a=>!['width','height','viewBox','x','y'].includes(a.name)).map(a=>`${a.name}="${esc(a.value)}"`).join(' ');const inside=new XMLSerializer().serializeToString(root).replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'');return {svg:`<g ${inherited}>${inside}</g>`,viewBox:vb.join(' '),ratio:vb[2]/vb[3]};
}
$('#svg-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const clean=sanitizeSVG(await file.text());checkpoint();const h=Math.min(project.bar.height*.75,project.bar.width*.7/clean.ratio),w=h*clean.ratio;const o=object('svg',project.bar.width/2,project.bar.height/2,{name:file.name.replace(/\.svg$/i,''),w,h,...clean});project.objects.push(o);selectObject(o.id);changed();status('SVG imported as one editable form. Mirror it in Selected form.');}catch(error){status(error.message);}e.target.value='';});
$('#project-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>30000000)throw Error('Choose a project smaller than 30 MB.');const p=validateProject(JSON.parse(await file.text()));p.barFormatVersion=3;for(const o of p.objects){if(o.type==='svg'){const cleaned=sanitizeSVG(`<svg viewBox="${esc(o.viewBox)}">${o.svg}</svg>`);o.svg=cleaned.svg;o.viewBox=cleaned.viewBox;}}checkpoint();project=p;selectedObject=null;selectedLayer=p.layers[0]?.id;syncUI();changed(false);renderer?.resetCamera();status('Project opened.');}catch(error){status(error.message);}e.target.value='';});
$('#art-file').addEventListener('change',async e=>{const file=e.target.files[0],layer=project.layers.find(l=>l.id===selectedLayer);if(!file||!layer)return;try{if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Use PNG, JPG or WebP artwork.');if(file.size>12000000)throw Error('Use artwork smaller than 12 MB.');const bitmap=await createImageBitmap(file);const c=document.createElement('canvas'),scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();checkpoint();layer.artwork=c.toDataURL('image/png');layer.visible=true;renderLayerList();renderLayerInspector();changed(false);status('Artwork applied. Adjust its scale, position and rotation below.');}catch(error){status(error.message);}e.target.value='';});

const libraryLink=document.createElement('a');libraryLink.href='./library.html';libraryLink.className='library-link';libraryLink.textContent='Frame library';libraryLink.target='_blank';libraryLink.rel='noopener';$('.file-actions').prepend(libraryLink);
const saveMobile=document.createElement('button');saveMobile.dataset.action='save-project';saveMobile.innerHTML='Editable project <small>JSON + artwork</small>';$('details.export-menu>div').append(saveMobile);
const ratioControls=document.createElement('div');ratioControls.className='ratio-controls';ratioControls.setAttribute('role','group');ratioControls.setAttribute('aria-label','Chocolate shape');ratioControls.innerHTML='<button data-bar-format="mfs749" aria-label="MFS No. 749 rectangle" aria-pressed="false" title="85 × 147 × 6 mm base · approximately 97 g before relief">No. 749</button><button data-bar-format="square" aria-label="Square 1:1" aria-pressed="false" title="85 × 85 × 3.2 mm · approximately 30 g">Square 1:1</button>';$('.dimension-grid').before(ratioControls);
document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
renderTools();renderPresets();syncUI();scheduleModel();renderer?.resetCamera();persist();
// Read-only diagnostics for local verification; project mutation stays behind editor actions.
window.chocolateStudio={snapshot:()=>clone(project),svg:()=>svgDocument(project),ready:()=>!!renderer,render:()=>renderer?.renderer.info.render};
