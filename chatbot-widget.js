(()=>{var _e={CONFIG:"app_ai_config_v3",SESSIONS:"app_ai_sessions_v3",ACTIVE:"app_ai_active_v3",USAGE:"app_ai_usage_v3",USAGE_LOGS:"app_ai_usage_history_v3",MEMORY:"app_ai_memory_v3",DOCS:"app_ai_docs_v3"};var Wt={gemini:[{id:"gemini-hydrogen",name:"Gemini Hydrogen (Latest)"},{id:"gemini-3.8-flash",name:"Gemini 3.8 Flash (Recommended - Active)"},{id:"gemini-3.8-pro",name:"Gemini 3.8 Pro (Deep Reasoning)"},{id:"gemini-2.5-flash",name:"Gemini 2.5 Flash"},{id:"gemini-2.5-pro",name:"Gemini 2.5 Pro"},{id:"gemini-2.0-flash",name:"Gemini 2.0 Flash"},{id:"gemini-1.5-flash",name:"Gemini 1.5 Flash (Legacy)"}],groq:[{id:"qwen/qwen3.8-27b",name:"Qwen 3.8 27B (Recommended - Active)"},{id:"llama-3.1-8b-instant",name:"Llama 3.1 8B Instant (Ultra Fast)"},{id:"llama-3.1-70b-versatile",name:"Llama 3.1 70B Versatile"},{id:"meta-llama/llama-prompt-guard-2-86m",name:"Llama Prompt Guard 2 86M"},{id:"meta-llama/llama-prompt-guard-2-22m",name:"Llama Prompt Guard 2 22M"},{id:"deepseek-r1-distill-llama-70b",name:"DeepSeek R1 Distill 70B"},{id:"mixtral-8x7b-32768",name:"Mixtral 8x7B"},{id:"gemma2-9b-it",name:"Gemma 2 9B IT"}],openai:[{id:"gpt-4o-mini",name:"GPT-4o Mini (Recommended)"},{id:"gpt-4o",name:"GPT-4o (Omni)"},{id:"gpt-4-turbo",name:"GPT-4 Turbo"}],copilot:[{id:"gpt-4o",name:"Copilot GPT-4o (Recommended)"},{id:"gpt-4o-mini",name:"Copilot GPT-4o Mini (Fast)"},{id:"o3-mini",name:"Copilot o3-mini (Reasoning)"},{id:"Phi-4",name:"Microsoft Phi-4"}],ollama:[{id:"llama3.2",name:"Llama 3.2 (Localhost)"},{id:"deepseek-r1:8b",name:"DeepSeek R1 8B (Localhost)"},{id:"qwen2.5-coder",name:"Qwen 2.5 Coder (Localhost)"},{id:"mistral",name:"Mistral (Localhost)"}],custom:[{id:"custom-model",name:"Custom Endpoint Model"}]},St="https://models.inference.ai.azure.com/chat/completions";function Os(T,m="gpt-4o",P=""){let C=String(P||"").trim()||St,y=String(T||"").trim(),r=/\.openai\.azure\.com/i.test(C)||/api-version=/i.test(C),E={"Content-Type":"application/json"};return y&&(r?E["api-key"]=y:E.Authorization=`Bearer ${y}`),{endpoint:C,headers:E,model:String(m||"gpt-4o").trim()||"gpt-4o",isAzureOpenAi:r}}function s(T,m={},P=[]){let C=document.createElement(T);for(let[y,r]of Object.entries(m||{}))if(!(r==null||r===!1))if(y==="className"||y==="class")C.className=String(r);else if(y==="textContent"||y==="text")C.textContent=String(r);else if(y==="dataset"&&typeof r=="object")for(let[E,M]of Object.entries(r))M!=null&&(C.dataset[E]=String(M));else y.startsWith("on")&&typeof r=="function"?C.addEventListener(y.slice(2).toLowerCase(),r):r===!0?C.setAttribute(y,""):C.setAttribute(y,String(r));for(let y of P||[])y!=null&&C.appendChild(typeof y=="string"?document.createTextNode(y):y);return C}function $t(T){if(T)for(;T.firstChild;)T.removeChild(T.firstChild)}var Yt={smallest:{label:"Smallest",sizePx:11},small:{label:"Small",sizePx:12},normal:{label:"Normal",sizePx:13.5},medium:{label:"Medium",sizePx:15},large:{label:"Large",sizePx:17},largest:{label:"Largest",sizePx:19}};function Ns(T){return(Yt[T]||Yt.normal).sizePx}var zs=[{id:"activeTab",label:"Active Tab"},{id:"selectedReq",label:"Selected Request"},{id:"pageErrors",label:"Page Errors"},{id:"domSelection",label:"DOM Selection"}];function qs(T){let m=new Set(zs.map(C=>C.id));function P(){$t(T);for(let C of zs){let y=m.has(C.id),r=s("span",{class:`gcb-ctx-chip ${y?"active":"muted"}`,title:y?`Click \xD7 to detach ${C.label}`:`Click to attach ${C.label}`},[s("button",{type:"button",class:"gcb-ctx-lbl",text:C.label,onClick:()=>{m.has(C.id)||(m.add(C.id),P())}}),y?s("button",{type:"button",class:"gcb-ctx-x","aria-label":`Remove ${C.label} context`,text:"\xD7",onClick:()=>{m.delete(C.id),P()}}):null]);T.appendChild(r)}}return P(),{isEnabled:C=>m.has(C),getEnabledIds:()=>Array.from(m),render:P}}function K(T){let m=typeof window<"u"?window:null;return m?.TDM_LIB&&typeof m.TDM_LIB.escHtml=="function"?m.TDM_LIB.escHtml(T||""):String(T||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function uo(T){let m=String(T||"").trim();return/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(m)||/^blob:/i.test(m)||/^https?:\/\//i.test(m)}function Bs(T){try{let m=new DOMParser().parseFromString(String(T||""),"image/svg+xml");if(m.querySelector("parsererror"))return"";let P=m.documentElement;if(!P||P.tagName.toLowerCase()!=="svg")return"";let C=new Set(["svg","g","path","rect","circle","ellipse","line","polyline","polygon","text","tspan","defs","lineargradient","radialgradient","stop","clippath","mask","pattern","title","desc","symbol","marker"]),y=new Set(["href","xlink:href","src"]),r=E=>{for(let M of Array.from(E.children)){let $=M.tagName.toLowerCase();if(!C.has($)){M.remove();continue}for(let I of Array.from(M.attributes)){let L=I.name.toLowerCase(),Q=I.value.trim();(L.startsWith("on")||y.has(L)&&!/^#/.test(Q)||L==="style"&&/expression\s*\(|javascript:|@import|url\s*\(/i.test(Q))&&M.removeAttribute(I.name)}r(M)}};for(let E of Array.from(P.attributes))E.name.toLowerCase().startsWith("on")&&P.removeAttribute(E.name);return r(P),new XMLSerializer().serializeToString(P)}catch{return""}}function ot(T){let m=[],P=[];return T=T.replace(/`([^`\n]+)`/g,(C,y)=>{let r=m.length;return m.push(y),"INL"+r+""}),T=T.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;|\s+"([^"]*)")?\)/g,(C,y,r)=>{let E=String(r||"").trim().replace(/&amp;/g,"&");if(!uo(E))return K(y||E);let M=P.length,$=y||"Generated Image";return P.push(`<div class="gcb-image-card"><div class="gcb-image-header"><span class="gcb-image-badge">\u{1F3A8} ${$}</span><div class="gcb-image-actions"><button type="button" class="gcb-img-btn" data-act="download-img">\u{1F4BE} Download</button><button type="button" class="gcb-img-btn" data-act="zoom-img">\u{1F50D} Zoom</button></div></div><div class="gcb-image-preview"><img src="${K(E)}" alt="${$}" class="gcb-rendered-img" loading="lazy" /></div></div>`),"IMG"+M+""}),T=T.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>"),T=T.replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>"),T=T.replace(/\[([^\]]+)\]\(([^)]+)\)/g,(C,y,r)=>{let E=String(r||"").trim().replace(/&amp;/g,"&");return`<a href="${/^https?:\/\//i.test(E)?K(E):"#"}" target="_blank" rel="noopener noreferrer">${y}</a>`}),T=T.replace(/\u0003IMG(\d+)\u0003/g,(C,y)=>P[parseInt(y,10)]||""),T=T.replace(/\u0003INL(\d+)\u0003/g,(C,y)=>'<code class="gcb-inline-code">'+K(m[parseInt(y,10)])+"</code>"),T}function Ko(T,m){let P=typeof m=="string"?m:JSON.stringify(m,null,2),C=document.createElement("a"),y=URL.createObjectURL(new Blob([P],{type:"application/json"}));C.href=y,C.download=T,C.click(),setTimeout(()=>URL.revokeObjectURL(y),1e3)}function Jo(T){let m=typeof T=="string"?T:JSON.stringify(T,null,2);navigator.clipboard?.writeText(m).catch(()=>{})}function mo(T){if(typeof T!="string")return T;try{return JSON.parse(T)}catch{return T}}function _s(T,m,P,C){let y=[];async function r(){let E=await T({action:"listTabs"});if(!E?.ok||!Array.isArray(E.tabs))return y;y=E.tabs;let M=m(),I=M!=null&&y.some(L=>L.id===M)?M:y.find(L=>L.active)?.id??y[0]?.id??null;if(I!==M&&P(I),$t(C),!y.length)return C.appendChild(s("span",{class:"gcb-tab-empty",text:"No inspectable http(s) tabs open"})),y;for(let L of y){let Q=L.id===I,de="";try{de=new URL(L.url).hostname.replace(/^www\./,"")}catch{}let J=(L.title||de||`Tab ${L.id}`).slice(0,22),we=s("div",{class:`gcb-tab-pill ${Q?"active":""}`,title:`${L.title||""}
${L.url||""}`}),N=s("button",{type:"button",class:"gcb-tab-switch","aria-label":`Control tab ${L.title||L.id}`,onClick:async()=>{P(L.id),await T({action:"switchTab",tabId:L.id}),r()}},[s("span",{class:`gcb-tab-dot ${Q?"live":""}`}),s("span",{class:"gcb-tab-title",text:J})]),O=s("button",{type:"button",class:"gcb-tab-x",title:"Close tab","aria-label":`Close tab ${L.title||L.id}`,text:"\xD7",onClick:async $e=>{$e.stopPropagation(),await T({action:"closeTab",tabId:L.id}),m()===L.id&&P(null),setTimeout(r,150)}});we.appendChild(N),we.appendChild(O),C.appendChild(we)}return y}return{refresh:r,getTabs:()=>y}}function Us(T){let m=`${T.type||""} ${T.label||""} ${T.selector||""}`.toLowerCase();return/email|e-mail/.test(m)?"qa.user@example.com":/phone|mobile|tel|contact/.test(m)?"+1-555-019-2834":/url|website|link/.test(m)?"https://example.com":/date/.test(m)?"2026-12-13":/number|qty|amount|age|zip|code/.test(m)?"42":/search|query|find/.test(m)?"dashboard":/first.?name/.test(m)?"Alex":/last.?name/.test(m)?"Morgan":/name|user/.test(m)?"Alex Morgan":T.tag==="textarea"||/comment|message|note|desc/.test(m)?"Automated test note from STARAGENT.":"Sample text"}function Wo(T,m,P,C,y,r){let E=s("div",{class:"gcb-msg bot"}),M=s("div",{class:"gcb-op-card-list"}),$=s("input",{type:"text",class:"gcb-op-input",placeholder:`Filter ${m}\u2026`,style:"max-width:140px;padding:2px 7px;font-size:0.68rem"});M.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F9ED} Found ${P.length} ${m}`}),s("div",{style:"display:flex;gap:6px;align-items:center"},[P.length>5?$:null,s("button",{type:"button",class:"gcb-img-btn",title:`Export all ${P.length} ${m} as JSON`,text:"\u2B07 JSON",onClick:()=>Ko(`${m}-${Date.now()}.json`,P)}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Interactive"})])]));let I=s("div",{style:"display:flex;flex-direction:column;gap:8px"}),L=async de=>{let J=await y({action:"operatorElementAction",tabId:C,op:"click",selector:de.clickSelector||de.selector});return J?.ok&&J.revealedJson!=null?Tt(T,{title:`Revealed JSON (${de.label||de.tag})`,path:"$",matches:[J.revealedJson],sourceUrl:de.selector},r):J?.ok&&J.revealedText&&Qo(T,de.label||de.selector,J.revealedText,r),J},Q=de=>{$t(I);let J=de.trim().toLowerCase(),we=J?P.filter(N=>`${N.label||""} ${N.href||""} ${N.selector||""}`.toLowerCase().includes(J)):P;if(!we.length){I.appendChild(s("div",{class:"gcb-op-empty",text:`No matching ${m} found.`}));return}for(let N of we.slice(0,J?120:60)){let O=s("div",{class:"gcb-op-el-card"}),$e=s("div",{class:"gcb-op-el-top"},[s("span",{class:"gcb-op-tag",text:`<${N.tag}>`}),s("span",{class:"gcb-op-lbl",text:N.label||N.selector}),s("button",{type:"button",class:"gcb-img-btn",title:"Inspect full attributes, styles, ARIA & XPath",text:"\u{1F50E} Details",onClick:async()=>{let Y=await y({action:"operatorInspectElement",tabId:C,query:N.selector});Y?.ok&&Y.element&&Da(T,Y.element,C,y,r)}}),s("button",{type:"button",class:"gcb-img-btn",title:"Highlight element on page",text:"\u{1F3AF} Highlight",onClick:()=>y({action:"operatorElementAction",tabId:C,op:"highlight",selector:N.selector})})]);O.appendChild($e),O.appendChild(s("code",{class:"gcb-op-sel",text:N.href?`${N.href} \xB7 ${N.selector}`:N.selector}));let ae=s("div",{class:"gcb-op-el-ctrl"});if(N.tag==="select"&&Array.isArray(N.options)&&N.options.length){let Y=s("select",{class:"gcb-op-select","aria-label":N.label||"Select option"});for(let he of N.options)Y.appendChild(s("option",{value:he.value,selected:he.selected,text:he.text||he.value}));Y.addEventListener("change",()=>{y({action:"operatorElementAction",tabId:C,op:"select",selector:N.selector,value:Y.value})}),ae.appendChild(Y)}else if(N.type==="checkbox"||N.type==="radio"||m==="checkboxes"){let Y=s("input",{type:N.type==="radio"?"radio":"checkbox",checked:!!N.checked,"aria-label":N.label||"Toggle"}),he=s("span",{class:"ws-note",text:N.checked?"Checked":"Unchecked"});Y.addEventListener("change",async()=>{await y({action:"operatorElementAction",tabId:C,op:"toggle",selector:N.selector}),he.textContent=Y.checked?"Checked":"Unchecked"}),ae.appendChild(Y),ae.appendChild(he)}else if(N.tag==="input"||N.tag==="textarea"){let Y=s(N.tag==="textarea"?"textarea":"input",{type:N.tag==="textarea"?void 0:"text",rows:N.tag==="textarea"?"2":void 0,class:"gcb-op-input",value:N.value||"",placeholder:`Type value for ${N.label}\u2026`}),he=s("button",{type:"button",class:"gcb-img-btn",title:"Auto-fill smart sample value onto page",text:"\u26A1 Auto-Fill",onClick:async()=>{let ke=Us(N);Y.value=ke,await y({action:"operatorElementAction",tabId:C,op:"fill",selector:N.selector,value:ke})}}),Ue=s("button",{type:"button",class:"gcb-img-btn",text:"\u270F\uFE0F Fill",onClick:()=>y({action:"operatorElementAction",tabId:C,op:"fill",selector:N.selector,value:Y.value})}),Pe=s("button",{type:"button",class:"gcb-img-btn",title:N.relatedButtonSelector?`Fill & click related button (${N.relatedButtonLabel||"Search"})`:"Fill & submit",text:`\u{1F50D} ${N.relatedButtonLabel?N.relatedButtonLabel.slice(0,14):"Search"}`,onClick:async()=>{let ke=Y.value||Us(N);Y.value=ke,await y({action:"operatorElementAction",tabId:C,op:"fill",selector:N.selector,value:ke}),N.relatedButtonSelector?await y({action:"operatorElementAction",tabId:C,op:"click",selector:N.relatedButtonSelector}):await y({action:"operatorElementAction",tabId:C,op:"submit",selector:N.selector})}});ae.appendChild(Y),ae.appendChild(he),ae.appendChild(Ue),ae.appendChild(Pe)}else N.tag==="a"?(/^https?:\/\//i.test(N.href||"")&&ae.appendChild(s("a",{href:N.href,target:"_blank",rel:"noopener noreferrer",class:"gcb-img-btn",text:"\u{1F517} Open"})),ae.appendChild(s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F4CB} Copy",onClick:()=>{navigator.clipboard?.writeText(N.href||N.selector).catch(()=>{})}})),ae.appendChild(s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F446} Click",onClick:()=>L(N)}))):ae.appendChild(s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F446} Click",onClick:()=>L(N)}));let re=s("button",{type:"button",class:"gcb-img-btn",title:"Save as step in Automation Studio",text:"\u{1F4BE} Step",onClick:()=>{let Y=window;if(Y.TDMAU&&Array.isArray(Y.TDMAU.steps)){let he=N.tag==="select"?"select":N.tag==="input"||N.tag==="textarea"?"fill":"click";Y.TDMAU.steps.push({enabled:!0,type:he,selector:N.selector,label:`Op: ${N.label||N.tag}`,ts:Date.now()}),Y.TDM?.emit?.("automationState",Y.TDMWS?.automation?.getState?.()),re.textContent="\u2713 Saved"}}});ae.appendChild(re),O.appendChild(ae),I.appendChild(O)}if(!J&&P.length>60){let N=s("button",{type:"button",class:"gcb-img-btn",text:`Show all ${P.length} ${m}`,onClick:()=>{$t(I);for(let O of P){let $e=s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:"gcb-op-tag",text:`<${O.tag}>`}),s("span",{class:"gcb-op-lbl",text:O.label||O.selector}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F446} Click",onClick:()=>L(O)})]),s("code",{class:"gcb-op-sel",text:O.href?`${O.href} \xB7 ${O.selector}`:O.selector})]);I.appendChild($e)}}});I.appendChild(N)}};Q(""),$.addEventListener("input",()=>Q($.value)),M.appendChild(I),E.appendChild(M),T.appendChild(E),r()}function Fs(T,m,P,C){let y=P.filter(M=>uo(M.src)).slice(0,36),r=s("div",{class:"gcb-msg bot"}),E=s("div",{class:"gcb-op-card-list"});if(E.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F5BC}\uFE0F Found ${P.length} image(s) (showing ${y.length})`}),s("div",{style:"display:flex;gap:4px;align-items:center"},[y.length?s("button",{type:"button",class:"gcb-img-btn",title:"Export image list JSON & trigger downloads",text:"\u2B07 Download All",onClick:()=>{let M=JSON.stringify(y.map(I=>({src:I.src,alt:I.alt||"",width:I.width||0,height:I.height||0})),null,2),$=document.createElement("a");$.href=URL.createObjectURL(new Blob([M],{type:"application/json"})),$.download=`images-${Date.now()}.json`,$.click(),URL.revokeObjectURL($.href)}}):null,s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})])])),!y.length)E.appendChild(s("div",{class:"gcb-op-empty",text:"No displayable images found on this page."}));else{let M=s("div",{class:"gcb-op-img-grid"});for(let $ of y){let I=s("div",{class:"gcb-op-img-tile"}),L=s("img",{src:$.src,alt:$.alt||"Page image",loading:"lazy",class:"gcb-op-img-thumb"}),Q=s("div",{class:"gcb-op-img-meta",text:$.width&&$.height?`${$.width}\xD7${$.height}`:$.kind||"img"}),de=s("div",{class:"gcb-op-img-acts"},[s("button",{type:"button",class:"gcb-img-btn",title:"Preview image",text:"\u{1F441}\uFE0F",onClick:()=>{let J=s("div",{class:"gcb-lightbox open"},[s("div",{class:"gcb-lightbox-inner"},[s("img",{src:$.src,alt:$.alt||"Preview"}),s("div",{class:"gcb-lightbox-bar"},[s("span",{text:$.alt||`${$.width||"?"}\xD7${$.height||"?"}`}),s("button",{type:"button",class:"gcb-img-btn",text:"\u2715 Close",onClick:()=>J.remove()})])])]);J.addEventListener("click",we=>{we.target===J&&J.remove()}),(m.getElementById("gcbPanel")||m).appendChild(J)}}),s("a",{href:$.src,download:($.alt||"image").replace(/[^a-z0-9_-]/gi,"_").slice(0,30)||"image",target:"_blank",rel:"noopener noreferrer",class:"gcb-img-btn",title:"Download image",text:"\u2B07"}),s("button",{type:"button",class:"gcb-img-btn",title:"Copy image URL",text:"\u{1F4CB}",onClick:()=>{navigator.clipboard?.writeText($.src).catch(()=>{})}})]);I.appendChild(L),I.appendChild(Q),I.appendChild(de),M.appendChild(I)}E.appendChild(M)}r.appendChild(E),T.appendChild(r),C()}function Un(T){let m=T?.requestBody;if(!m)return null;try{let P=typeof m=="string"?JSON.parse(m):m,C=typeof P?.query=="string"?P.query.trim():"";if(!C)return null;let y=/^mutation\b/i.test(C)?"mutation":/^subscription\b/i.test(C)?"subscription":"query",r=C.match(/^(?:query|mutation|subscription)\s+([A-Za-z0-9_]+)/i),E=P?.operationName||r?.[1]||"GraphQL";return{opType:y,opName:String(E)}}catch{return null}}function Qt(T,m,P,C){let y=s("input",{type:"text",class:"gcb-op-input",placeholder:"JSONPath e.g. $.data[*] or $..id",style:"flex:1;min-width:120px;padding:2px 7px;font-size:0.66rem;font-family:monospace"}),r=()=>{let M=y.value.trim(),$=T(),I=mo($);if(!M){let Q=typeof I=="string"?I:JSON.stringify(I,null,2);m.textContent=(Q||"(empty)").slice(0,4e3),C&&C.dataset.baseTitle&&(C.textContent=C.dataset.baseTitle);return}let L=globalThis.TDM_AI_OP;if(!L?.evalJsonPath||I==null||typeof I!="object"){m.textContent="\u26A0\uFE0F JSONPath requires a valid JSON object or array.";return}try{let Q=L.evalJsonPath(I,M),de=Q.length===1?Q[0]:Q;C&&(C.dataset.baseTitle||(C.dataset.baseTitle=C.textContent||""),C.textContent=`${C.dataset.baseTitle} \xB7 JSONPath (${Q.length} match${Q.length===1?"":"es"})`),m.textContent=JSON.stringify(de,null,2).slice(0,4e3)}catch(Q){m.textContent=`\u26A0\uFE0F ${Q instanceof Error?Q.message:String(Q)}`}};y.addEventListener("input",r);let E=()=>{let M=y.value.trim(),$=mo(T()),I=globalThis.TDM_AI_OP;if(M&&I?.evalJsonPath&&$&&typeof $=="object")try{let L=I.evalJsonPath($,M);return L.length===1?L[0]:L}catch{}return $};return s("div",{style:"display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:5px 0"},[y,s("button",{type:"button",class:"gcb-img-btn",title:"Copy full or filtered JSON",text:"\u{1F4CB} Copy JSON",onClick:()=>Jo(E())}),s("button",{type:"button",class:"gcb-img-btn",title:"Download full or filtered JSON file",text:"\u2B07 .json",onClick:()=>Ko(`${P}-${Date.now()}.json`,E())})])}function Yo(T,m,P,C,y,r){let E=s("div",{class:"gcb-msg bot"}),M=s("div",{class:"gcb-op-card-list"}),$=m.filter(O=>O.statusCode>=400||O.statusCode===0||!!O.error).length,I="all",L=[...m],Q=s("input",{type:"text",class:"gcb-op-input",placeholder:"Filter URL, method, status, body\u2026",style:"max-width:170px;padding:2px 7px;font-size:0.68rem"}),de=(O,$e)=>s("button",{type:"button",class:`gcb-img-btn${$e==="all"?" active":""}`,text:O,"data-api-mode":$e,onClick:ae=>{I=$e,M.querySelectorAll("[data-api-mode]").forEach(re=>re.classList.toggle("active",re===ae.currentTarget)),N(!1)}});M.appendChild(s("div",{class:"gcb-op-card-head",style:"flex-wrap:wrap"},[s("strong",{text:`\u{1F4E1} API Traffic (${m.length} total, ${$} errors)`}),s("div",{style:"display:flex;gap:4px;align-items:center;flex-wrap:wrap"},[Q,de("All","all"),de("Failed","err"),de("WS","ws"),s("button",{type:"button",class:"gcb-img-btn",title:"Download filtered API traffic as JSON",text:"\u2B07 JSON",onClick:()=>Ko(`api-traffic-${Date.now()}.json`,L)}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})])]));let J=s("div",{style:"display:flex;flex-direction:column;gap:8px"}),we=O=>{let $e=O.statusCode??(O.error?"ERR":"pending"),ae=typeof O.statusCode=="number"&&O.statusCode>=400||!!O.error,re=O.responseTime!=null?`${Math.round(O.responseTime)}ms`:"\u2014",Y=O.url||"";try{let R=new URL(O.url);Y=R.pathname+R.search}catch{}let he=Un(O),Ue=O.type==="websocket"||O.type==="sse"?`${O.type.toUpperCase()}${Array.isArray(O.wsFrames)?` (${O.wsFrames.length})`:""}`:"",Pe=s("div",{class:"gcb-op-el-card"});Pe.appendChild(s("div",{class:"gcb-op-el-top"},[s("span",{class:"gcb-op-tag",text:he?`GQL:${he.opType.toUpperCase()}`:Ue||String(O.method||"GET").toUpperCase()}),s("span",{class:"gcb-op-lbl",title:O.url||"",text:he?`${he.opName} \xB7 ${Y}`:Y.length>56?Y.slice(0,54)+"\u2026":Y}),s("span",{class:`gcb-api-st ${ae?"err":"ok"}`,text:`${$e} \xB7 ${re}`})]));let ke=O.responseBody??null,xe=s("summary",{text:"Live Response"}),Le=s("pre",{class:"gcb-api-run-out"}),ce=Qt(()=>ke,Le,"api-response",xe),Ce=s("details",{class:"gcb-api-details",open:!0,style:"display:none"},[xe,ce,Le]),ye=async(R,le,ge,Ne)=>{if(Ce.style.display="",Ce.open=!0,/^wss?:/i.test(le||"")||O.type==="websocket"){let F=Array.isArray(O.wsFrames)?O.wsFrames:[];ke=F,xe.dataset.baseTitle=`WebSocket Stream \xB7 ${F.length} frame(s)`,xe.textContent=xe.dataset.baseTitle,Le.textContent=F.length?F.slice(-30).map(Te=>`[${Te.dir||"msg"}] ${typeof Te.data=="string"?Te.data:JSON.stringify(Te.data)}`).join(`
`):`WebSocket URL: ${le}
(No frames captured yet \u2014 interact with the page to stream live frames.)`;return}if(!P){xe.textContent="Live Response \xB7 \u26A0\uFE0F No tab",Le.textContent="\u26A0\uFE0F No browser tab attached.";return}xe.textContent="Live Response \xB7 \u23F3 Running\u2026",Le.textContent="Executing request in controlled tab\u2026",Le.classList.add("running");let ut=Ne&&!["GET","HEAD"].includes(String(R||"GET").toUpperCase())?Ne:void 0,st;try{st=await C({action:"executeInTab",tabId:P,fetchArgs:[le,{method:R||"GET",headers:ge,...ut?{body:ut}:{}}]})}finally{Le.classList.remove("running")}let ue=st?.result;if(!st?.ok||!ue?.ok)ke={error:ue?.error||st?.error||"Request failed"},xe.dataset.baseTitle="Live Response \xB7 \u274C Failed",xe.textContent=xe.dataset.baseTitle,Le.textContent=`\u274C ${ue?.error||st?.error||"Request failed"}`;else{let F=ue.text||"";ke=F;try{let Te=JSON.parse(F);ke=Te,F=JSON.stringify(Te,null,2)}catch{}xe.dataset.baseTitle=`Live Response \xB7 HTTP ${ue.status} ${ue.statusText||""} (${ue.elapsed}ms)`,xe.textContent=xe.dataset.baseTitle,Le.textContent=F.slice(0,4e3)||"(empty body)"}},Fe={};for(let[R,le]of Object.entries(O.requestHeaders||{}))/^(host|content-length|connection|origin|referer)$/i.test(R)||(Fe[R]=le);let at=O.requestBody!=null?typeof O.requestBody=="string"?O.requestBody:JSON.stringify(O.requestBody,null,2):"",Me=s("div",{style:"display:none;flex-direction:column;gap:5px;padding:6px;margin-top:4px;border-radius:6px;background:rgba(15,23,42,0.55);border:1px solid rgba(56,189,248,0.22)"}),me=s("select",{class:"gcb-op-select",style:"max-width:90px","aria-label":"HTTP Method"},["GET","POST","PUT","PATCH","DELETE","HEAD","OPTIONS"].map(R=>s("option",{value:R,text:R,selected:String(O.method||"GET").toUpperCase()===R}))),bt=s("input",{type:"text",class:"gcb-op-input",value:O.url||"",style:"flex:1","aria-label":"Request URL"}),Xt=s("textarea",{class:"gcb-op-input",rows:"2",placeholder:"Headers JSON",style:"font-family:monospace;font-size:0.65rem",value:JSON.stringify(Fe,null,2)}),g=s("textarea",{class:"gcb-op-input",rows:"3",placeholder:"Request Body (JSON or raw text)",style:"font-family:monospace;font-size:0.65rem",value:at});Me.appendChild(s("div",{style:"display:flex;gap:5px"},[me,bt])),Me.appendChild(Xt),Me.appendChild(g),Me.appendChild(s("div",{style:"display:flex;gap:6px;justify-content:flex-end"},[s("button",{type:"button",class:"gcb-img-btn",text:"\u25B6 Execute Edited",onClick:async()=>{let R=Fe;try{R=JSON.parse(Xt.value||"{}")}catch{}await ye(me.value,bt.value.trim(),R,g.value)}})]));let At=s("div",{class:"gcb-op-el-ctrl"},[s("button",{type:"button",class:"gcb-img-btn",title:"Replay request in controlled browser tab",text:"\u25B6 Run",onClick:()=>ye(O.method||"GET",O.url,Fe,at)}),s("button",{type:"button",class:"gcb-img-btn",title:"Modify method, URL, headers or JSON body before running",text:"\u270F\uFE0F Edit",onClick:()=>{Me.style.display=Me.style.display==="none"?"flex":"none"}}),s("button",{type:"button",class:"gcb-img-btn",title:"Inspect request in Extension Runner / Network tab",text:"\u{1F50D} Inspect",onClick:()=>{r&&r(O)}}),s("button",{type:"button",class:"gcb-img-btn",title:"Copy as cURL command",text:"\u{1F4CB} cURL",onClick:()=>{let R=String(O.method||"GET").toUpperCase(),le=Object.entries(O.requestHeaders||{}).slice(0,12).map(([Ne,ut])=>`-H '${Ne}: ${String(ut).replace(/'/g,"'\\''")}'`).join(" "),ge=O.requestBody!=null&&!["GET","HEAD"].includes(R)?` -d '${(typeof O.requestBody=="string"?O.requestBody:JSON.stringify(O.requestBody)).replace(/'/g,"'\\''")}'`:"";navigator.clipboard?.writeText(`curl -X ${R} '${O.url}' ${le}${ge}`.trim()).catch(()=>{})}}),s("button",{type:"button",class:"gcb-img-btn",title:"Create 200 OK mock rule for this endpoint",text:"\u{1F3AD} Mock",onClick:async()=>{let R=O.responseBody!=null?typeof O.responseBody=="string"?O.responseBody:JSON.stringify(O.responseBody,null,2):JSON.stringify({mocked:!0,endpoint:Y},null,2),le=await C({action:"addMock",tabId:P,mock:{method:String(O.method||"GET").toUpperCase(),matchType:"contains",pattern:Y.split("?")[0]||O.url,status:ae?200:Number(O.statusCode)||200,statusText:"OK",delayMs:0,headers:{"content-type":"application/json"},body:R,mode:"mock",headerMatch:"",bodyContains:"",sequence:null}});Ce.style.display="",Ce.open=!0,xe.textContent=le?.ok?"\u{1F3AD} Mock Rule Active":"\u274C Mock Failed",Le.textContent=le?.ok?`Added active HTTP 200 mock matching "${Y.split("?")[0]||O.url}". Disable anytime in API Workspace -> Mocks.`:String(le?.error||"Could not add mock")}}),s("button",{type:"button",class:"gcb-img-btn",title:"Scan request & response for PII / tokens / secrets",text:"\u{1F6E1}\uFE0F PII",onClick:()=>{let R=globalThis.TDMLib,le=JSON.stringify({headers:O.requestHeaders,req:O.requestBody,res:O.responseBody}),ge=R?.detectSensitiveData?R.detectSensitiveData(le):[];ke=ge,Ce.style.display="",Ce.open=!0,xe.textContent=`\u{1F6E1}\uFE0F Secret/PII Scan \xB7 ${ge.length} match(es)`,Le.textContent=ge.length?ge.slice(0,15).map(Ne=>`[${Ne.severity}] ${Ne.type}: ${Ne.masked}`).join(`
`):"\u2705 No tokens, emails, keys, or sensitive patterns detected in this API."}}),s("button",{type:"button",class:"gcb-img-btn",title:"Generate JSON Schema contract from response payload",text:"\u{1F4D0} Schema",onClick:()=>{let R=globalThis.TDM_AI_OP,le=mo(O.responseBody);if(Ce.style.display="",Ce.open=!0,le==null||typeof le>"u"){xe.textContent="\u{1F4D0} JSON Schema \xB7 No body",Le.textContent="Click \u25B6 Run first or choose a call with a JSON response body.";return}let ge=R?.inferJsonSchema?R.inferJsonSchema(le):{type:typeof le};ke=ge,xe.textContent="\u{1F4D0} Generated JSON Schema",Le.textContent=JSON.stringify(ge,null,2).slice(0,4e3)}})]);if(Pe.appendChild(At),Pe.appendChild(Me),Array.isArray(O.wsFrames)&&O.wsFrames.length){let R=s("pre",{class:"gcb-api-run-out",text:O.wsFrames.slice(-25).map(ge=>`[${ge.dir||"msg"}] ${typeof ge.data=="string"?ge.data:JSON.stringify(ge.data)}`).join(`
`).slice(0,3e3)}),le=s("details",{class:"gcb-api-details"},[s("summary",{text:`WebSocket Frames (${O.wsFrames.length})`}),Qt(()=>O.wsFrames,R,"ws-frames"),R]);Pe.appendChild(le)}else if(O.responseBody!=null||O.requestBody!=null||O.requestHeaders!=null){let R={requestHeaders:O.requestHeaders??null,request:mo(O.requestBody)??null,response:mo(O.responseBody)??null},le=s("summary",{text:"Payload, Headers & Response JSON"}),ge=s("pre",{class:"gcb-api-run-out",text:JSON.stringify(R,null,2).slice(0,4e3)}),Ne=s("details",{class:"gcb-api-details"},[le,Qt(()=>R,ge,"api-payload-response",le),ge]);Pe.appendChild(Ne)}return Pe.appendChild(Ce),Pe},N=(O=!1)=>{$t(J);let $e=Q.value.trim().toLowerCase();if(L=m.filter(re=>{if(I==="err"&&!(re.statusCode>=400||re.statusCode===0||re.error)||I==="ws"&&re.type!=="websocket"&&re.type!=="sse")return!1;if($e){let Y=`${re.method||""} ${re.statusCode||""} ${re.url||""} ${typeof re.requestBody=="string"?re.requestBody:JSON.stringify(re.requestBody||"")} ${typeof re.responseBody=="string"?re.responseBody:JSON.stringify(re.responseBody||"")}`.toLowerCase();if(!$e.split(/\s+/).filter(Boolean).every(he=>Y.includes(he)))return!1}return!0}),!L.length){J.appendChild(s("div",{class:"gcb-op-empty",text:"No API requests matched this filter."}));return}let ae=O||$e?L.length:25;for(let re of L.slice(0,ae))J.appendChild(we(re));!O&&!$e&&L.length>25&&J.appendChild(s("button",{type:"button",class:"gcb-img-btn",text:`Show all ${L.length} matching requests`,onClick:()=>N(!0)}))};Q.addEventListener("input",()=>N(!1)),N(!1),M.appendChild(J),E.appendChild(M),T.appendChild(E),y()}function js(T,m,P){let C=m?.emails||[],y=m?.phones||[],r=s("div",{class:"gcb-msg bot"}),E=s("div",{class:"gcb-op-card-list"});if(E.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F4C7} Contacts (${C.length} email(s), ${y.length} phone(s))`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})])),!C.length&&!y.length)E.appendChild(s("div",{class:"gcb-op-empty",text:"No email addresses or phone numbers found on this page."}));else{for(let M of C)E.appendChild(s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:"gcb-op-tag",text:"EMAIL"}),s("a",{href:`mailto:${M}`,class:"gcb-op-lbl",text:M}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F4CB} Copy",onClick:()=>{navigator.clipboard?.writeText(M).catch(()=>{})}})])]));for(let M of y)E.appendChild(s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:"gcb-op-tag",text:"PHONE"}),s("a",{href:`tel:${M}`,class:"gcb-op-lbl",text:M}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F4CB} Copy",onClick:()=>{navigator.clipboard?.writeText(M).catch(()=>{})}})])]))}r.appendChild(E),T.appendChild(r),P()}function Gs(T,m,P,C){let y=s("div",{class:"gcb-msg bot"}),r=s("div",{class:"gcb-op-card-list"});if(r.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F6A8} Console & Network Errors (${m.length})`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})])),!m.length)r.appendChild(s("div",{class:"gcb-op-empty",text:"\u2705 No runtime or HTTP errors captured on this tab."}));else for(let E of m.slice(0,15)){let M=E.error||E.message||`${E.method||"REQ"} ${E.statusCode||"ERR"} ${E.url||""}`;r.appendChild(s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:"gcb-api-st err",text:E.type==="error"?"JS ERR":`HTTP ${E.statusCode||"ERR"}`}),s("span",{class:"gcb-op-lbl",title:M,text:M.slice(0,72)}),s("button",{type:"button",class:"gcb-img-btn",text:"\u2728 Fix with AI",onClick:()=>P(E)})])]))}y.appendChild(r),T.appendChild(y),C()}function Hs(T,m,P){let C=s("div",{class:"gcb-msg bot"}),y=s("div",{class:"gcb-op-card-list"});y.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:"\u{1F4F8} Tab Screenshot"}),s("div",{style:"display:flex;gap:4px;align-items:center"},[s("a",{href:m,download:`screenshot-${Date.now()}.png`,class:"gcb-img-btn",text:"\u2B07 Download PNG"}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})])])),y.appendChild(s("img",{src:m,alt:"Tab screenshot",class:"gcb-rendered-img",style:"max-height:260px;object-fit:contain"})),C.appendChild(y),T.appendChild(C),P()}function Vs(T,m,P){let C=Object.entries(m?.localStorage||{}),y=Object.entries(m?.sessionStorage||{}),r=Array.isArray(m?.cookies)?m.cookies:[],E=s("div",{class:"gcb-msg bot"}),M=s("div",{class:"gcb-op-card-list"});M.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F5C4}\uFE0F Storage (${C.length} local, ${y.length} session, ${r.length} cookies)`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})]));let $=(I,L,Q)=>{M.appendChild(s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:"gcb-op-tag",text:I}),s("span",{class:"gcb-op-lbl",text:`${L}: ${String(Q).slice(0,60)}`}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F4CB} Copy",onClick:()=>{navigator.clipboard?.writeText(String(Q)).catch(()=>{})}})])]))};if(!C.length&&!y.length&&!r.length)M.appendChild(s("div",{class:"gcb-op-empty",text:"No localStorage, sessionStorage, or cookies found."}));else{for(let[I,L]of C.slice(0,15))$("LOCAL",I,L);for(let[I,L]of y.slice(0,15))$("SESSION",I,L);for(let I of r.slice(0,15))$("COOKIE",I.name||"",I.value||"")}E.appendChild(M),T.appendChild(E),P()}function Js(T,m,P,C){let{url:y,title:r,audit:E,focusKind:M="full"}=m||{},$=E?.perf||{},I=Array.isArray(E?.a11y?.issues)?E.a11y.issues:[],L=E?.seo||{},Q=Array.isArray(E?.requests)?E.requests:[],de=Array.isArray(E?.cookies)?E.cookies:[],J=E?.storage||{localStorage:{},sessionStorage:{}},we=Q.filter(ce=>ce.type==="fetch"||ce.type==="xhr"||ce.type==="websocket"),N=Q.filter(ce=>ce.type==="error"||ce.statusCode>=400||ce.statusCode===0||!!ce.error),O=globalThis.TDMLib,$e=O?.securityAudit?O.securityAudit(Q,J,de):{findings:[]},ae=Array.isArray($e?.findings)?$e.findings:[],re=I.filter(ce=>ce.severity==="high").length,Y=ae.filter(ce=>ce.severity==="high"||ce.severity==="critical").length,he=s("span",{class:"gcb-usage-pill",style:"display:none",text:""}),Ue=globalThis.TDM_AI_OP;Ue?.compareAndSaveAuditBaseline&&Ue.compareAndSaveAuditBaseline(y||r||"active",{loadMs:$.loadMs||0,a11yCount:I.length,secCount:ae.length,errCount:N.length}).then(ce=>{Array.isArray(ce?.deltas)&&ce.deltas.length&&(he.textContent=`\u0394 ${ce.deltas.join(" \xB7 ")}`,he.style.display="")});let Pe=s("div",{class:"gcb-msg bot"}),ke=s("div",{class:"gcb-op-card-list"});ke.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F9EA} Full Extension Audit \u2014 ${r||y||"Active Tab"}`}),s("div",{style:"display:flex;gap:4px;align-items:center"},[he,s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})])])),y&&ke.appendChild(s("div",{class:"gcb-op-sel",text:y}));let xe=(ce,Ce,ye,Fe="",at=[])=>{let Me=s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:`gcb-api-st ${Fe}`,text:ce}),s("span",{class:"gcb-op-lbl",text:`${Ce} \u2014 ${ye}`})])]);if(at.length){let me=s("details",{class:"gcb-api-details",open:M!=="full"},[s("summary",{text:`View ${at.length} finding(s)`}),...at.slice(0,12).map(bt=>s("div",{class:"gcb-op-sel",text:`\u2022 ${bt}`}))]);Me.appendChild(me)}ke.appendChild(Me)};if(M==="full"||M==="perf"){let ce=[$.ttfb!=null?`TTFB ${$.ttfb}ms`:null,$.fcp!=null?`FCP ${$.fcp}ms`:null,$.loadMs!=null?`Load ${$.loadMs}ms`:null,`${$.resourceCount||0} res (${$.transferKB||0} KB)`,$.mem?`Heap ${$.mem.usedMB}MB`:null].filter(Boolean).join(" \xB7 "),Ce=($.slowResources||[]).map(Fe=>`${Fe.dur}ms [${Fe.type}] ${String(Fe.name).slice(0,75)}`),ye=($.loadMs||0)>3500||($.longTasks||0)>3?"err":"ok";xe("PERF","Performance",ce||"No timing entries",ye,Ce)}if(M==="full"||M==="a11y"){let ce=re>0?"err":I.length?"":"ok",Ce=I.map(ye=>`[${ye.severity}] ${ye.msg}${ye.selector?` (${ye.selector})`:""}`);xe("A11Y","Accessibility",`${I.length} issue(s) (${re} high)`,ce,Ce)}if(M==="full"||M==="seo"){let ce=[`Title: ${L.title||"(missing)"}`,`Description: ${L.description?L.description.slice(0,70):"(missing)"}`,`Canonical: ${L.canonical||"(none)"}`,`DOM: ${L.totalNodes||0} nodes \xB7 ${L.scripts||0} scripts \xB7 ${L.brokenImages||0} broken imgs`],Ce=!L.title||!L.description||L.h1Count===0||(L.brokenImages||0)>0?"err":"ok";xe("SEO","SEO & DOM",`${L.h1Count||0} <h1> \xB7 ${L.totalNodes||0} nodes \xB7 ${L.brokenImages||0} broken imgs`,Ce,ce)}if(M==="full"||M==="security"){let ce=ae.map(ye=>`[${ye.severity||"info"}] ${ye.title||ye.msg||ye.category||"Finding"}${ye.url?` \u2014 ${String(ye.url).slice(0,50)}`:""}`),Ce=Y>0?"err":ae.length?"":"ok";xe("SEC","Security Audit",`${ae.length} finding(s) (${Y} high)`,Ce,ce)}if(M==="full"||M==="network"){let ce=N.slice(0,10).map(ye=>`${ye.statusCode||"ERR"} ${ye.method||"JS"} ${String(ye.url||ye.message||"").slice(0,70)}`),Ce=N.length>0?"err":"ok";xe("NET","Network & Runtime",`${we.length} API/WS call(s) \xB7 ${N.length} error(s)`,Ce,ce)}let Le=s("div",{style:"display:flex;flex-wrap:wrap;gap:6px;margin-top:4px"},[s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F310} Open Network",onClick:()=>P("network")}),s("button",{type:"button",class:"gcb-img-btn",text:"\u26A1 Open Perf Lab",onClick:()=>P("perf")}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F6E1}\uFE0F Open Security",onClick:()=>P("security")}),s("button",{type:"button",class:"gcb-img-btn",text:"\u2328\uFE0F Open Console",onClick:()=>P("console")})]);ke.appendChild(Le),Pe.appendChild(ke),T.appendChild(Pe),C()}function Ks(T,m,P,C){let y=globalThis.TDM_AI_OP,r=Array.isArray(m?.assertions)?m.assertions:[],E=!!m?.passedAll,M=(L,Q,de)=>{let J=URL.createObjectURL(new Blob([Q],{type:de})),we=document.createElement("a");we.href=J,we.download=L,we.click(),setTimeout(()=>URL.revokeObjectURL(J),1e3)},$=s("div",{class:"gcb-msg bot"}),I=s("div",{class:"gcb-op-card-list"});I.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`${E?"\u2705 QA PASSED":"\u274C QA FAILED"} \u2014 ${m?.title||m?.url||"Active Tab"}`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F QA Pipeline \xB7 0 tok"})]));for(let L of r)I.appendChild(s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:`gcb-api-st ${L.passed?"ok":"err"}`,text:L.passed?"PASS":"FAIL"}),s("span",{class:"gcb-op-lbl",text:`${L.name} \u2014 ${L.detail}`})])]));I.appendChild(s("div",{style:"display:flex;flex-wrap:wrap;gap:6px;margin-top:4px"},[s("button",{type:"button",class:"gcb-img-btn",text:"\u2B07 QA Report .md",onClick:()=>M(`qa-report-${Date.now()}.md`,y?.buildQaMarkdownReport?y.buildQaMarkdownReport(m):JSON.stringify(m,null,2),"text/markdown")}),s("button",{type:"button",class:"gcb-img-btn",text:"\u2B07 JUnit .xml",onClick:()=>M(`qa-junit-${Date.now()}.xml`,y?.buildQaJunitXml?y.buildQaJunitXml(m):"","application/xml")}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F310} Network",onClick:()=>P("network")}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F3AF} Automation",onClick:()=>P("automation")})])),$.appendChild(I),T.appendChild($),C()}function Ws(T,m,P,C){let y=Array.isArray(m?.routes)?m.routes:[],r=y.filter($=>$.errCount>0||$.brokenImgs>0).length,E=s("div",{class:"gcb-msg bot"}),M=s("div",{class:"gcb-op-card-list"});M.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F577}\uFE0F Route Health Crawl (${y.length} routes \xB7 ${r} with issues)`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})]));for(let $ of y){let I=$.url;try{I=new URL($.url).pathname||"/"}catch{}let L=$.errCount>0||$.brokenImgs>0;M.appendChild(s("div",{class:"gcb-op-el-card"},[s("div",{class:"gcb-op-el-top"},[s("span",{class:`gcb-api-st ${L?"err":"ok"}`,text:L?`${$.errCount} ERR`:"OK"}),s("span",{class:"gcb-op-lbl",title:$.url,text:`${I} (${$.loadMs||0}ms \xB7 ${$.apiCount||0} API \xB7 ${$.brokenImgs||0} img)`}),s("button",{type:"button",class:"gcb-img-btn",text:"\u2197 Open",onClick:()=>P($.url)})])]))}E.appendChild(M),T.appendChild(E),C()}function Ys(T,m,P,C,y){let r=s("div",{class:"gcb-msg bot"}),E=s("div",{class:"gcb-op-card-list"});E.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F4CE} Inject File Upload (${P.length} input found)`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})]));let M=s("select",{class:"gcb-op-select","aria-label":"Target file input"},(P.length?P:[{label:'First <input type="file"> on page',selector:'input[type="file"]'}]).map(L=>s("option",{value:L.selector||'input[type="file"]',text:`${L.label||"File input"} (${L.selector||'input[type="file"]'})`}))),$=s("div",{class:"gcb-op-sel",text:"Choose any file below to attach directly via DataTransfer."}),I=s("input",{type:"file",class:"gcb-op-input",onChange:async()=>{let L=I.files?.[0];if(!L)return;if(L.size>10*1024*1024){$.textContent="\u26A0\uFE0F File too large (>10 MB limit for extension bridge).";return}$.textContent=`\u23F3 Attaching ${L.name}\u2026`;let Q=await L.arrayBuffer(),de=new Uint8Array(Q),J="";for(let N=0;N<de.length;N++)J+=String.fromCharCode(de[N]);let we=await C({action:"operatorAttachFile",tabId:m,selector:M.value,fileName:L.name,mimeType:L.type||"application/octet-stream",base64:btoa(J)});$.textContent=we?.ok?`\u2705 Attached ${we.fileName} (${Math.round((we.size||0)/1024)} KB) to ${we.selector}`:`\u26A0\uFE0F ${we?.error||"Could not attach file"}`}});E.appendChild(s("div",{class:"gcb-op-el-card"},[M,I,$])),r.appendChild(E),T.appendChild(r),y()}function Da(T,m,P,C,y){let r=s("div",{class:"gcb-msg bot"}),E=s("div",{class:"gcb-op-card-list"}),M=m.rect?`${m.rect.width}\xD7${m.rect.height} @ (${m.rect.x}, ${m.rect.y})`:"\u2014";E.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F50E} Element Details: <${m.tag}>${m.id?`#${m.id}`:""}`}),s("span",{class:"gcb-usage-pill",text:`${m.visible?"Visible":"Hidden"} \xB7 ${M}`})]));let $=s("div",{class:"gcb-op-el-card"});$.appendChild(s("code",{class:"gcb-op-sel",text:`CSS: ${m.selector}
XPath: ${m.xpath}`})),m.text&&$.appendChild(s("div",{class:"gcb-op-sel",text:`Text: ${m.text.slice(0,260)}`})),$.appendChild(s("div",{class:"gcb-op-el-ctrl"},[s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F3AF} Highlight",onClick:()=>C({action:"operatorElementAction",tabId:P,op:"highlight",selector:m.selector})}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F446} Click",onClick:()=>C({action:"operatorElementAction",tabId:P,op:"click",selector:m.selector})}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F4CB} Selector",onClick:()=>Jo(m.selector)}),s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F4CB} XPath",onClick:()=>Jo(m.xpath)}),s("button",{type:"button",class:"gcb-img-btn",text:"\u2B07 JSON",onClick:()=>Ko(`element-${m.tag}-${Date.now()}.json`,m)})]));let I=s("pre",{class:"gcb-api-run-out",text:JSON.stringify({attributes:m.attributes,dataset:m.dataset,aria:m.aria,styles:m.styles},null,2).slice(0,4e3)}),L=s("summary",{text:"Attributes, dataset (data-*), ARIA & Computed Styles"});$.appendChild(s("details",{class:"gcb-api-details",open:!0},[L,Qt(()=>m,I,"element-details",L),I])),m.outerHTML&&$.appendChild(s("details",{class:"gcb-api-details"},[s("summary",{text:"outerHTML snippet"}),s("pre",{class:"gcb-api-run-out",text:m.outerHTML})])),E.appendChild($),r.appendChild(E),T.appendChild(r),y()}function Qs(T,m,P){let C=s("div",{class:"gcb-msg bot"}),y=s("div",{class:"gcb-op-card-list"}),r=Array.isArray(m?.jsonLd)?m.jsonLd.length:0,E=Array.isArray(m?.embeddedJson)?m.embeddedJson.length:0,M=Object.keys(m?.globals||{}).length,$=Object.keys(m?.meta||{}).length;y.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F9EC} Exposed Page Data (JSON-LD: ${r}, Embedded JSON: ${E}, Globals: ${M}, Meta: ${$})`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})]));let I=s("pre",{class:"gcb-api-run-out",text:JSON.stringify(m,null,2).slice(0,4500)}),L=s("div",{class:"gcb-op-el-card"},[Qt(()=>m,I,"page-exposed-data"),I]);y.appendChild(L),C.appendChild(y),T.appendChild(C),P()}function Tt(T,m,P){let C=s("div",{class:"gcb-msg bot"}),y=s("div",{class:"gcb-op-card-list"}),r=Array.isArray(m?.matches)?m.matches:[],E=r.length===1?r[0]:r;y.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F9E9} ${m.title} \xB7 ${m.path} (${r.length} result${r.length===1?"":"s"})`}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})]));let M=s("pre",{class:"gcb-api-run-out",text:JSON.stringify(E,null,2).slice(0,4500)}),$=s("div",{class:"gcb-op-el-card"},[m.sourceUrl?s("code",{class:"gcb-op-sel",text:m.sourceUrl}):null,Qt(()=>E,M,"jsonpath-extract"),M]);y.appendChild($),C.appendChild(y),T.appendChild(C),P()}function Qo(T,m,P,C){let y=s("div",{class:"gcb-msg bot"}),r=s("div",{class:"gcb-op-card-list"});r.appendChild(s("div",{class:"gcb-op-card-head"},[s("strong",{text:`\u{1F4E6} Expanded / Revealed Data (${String(m||"Element").slice(0,48)})`}),s("div",{style:"display:flex;gap:5px;align-items:center"},[s("button",{type:"button",class:"gcb-img-btn",text:"\u{1F4CB} Copy",onClick:()=>Jo(P)}),s("button",{type:"button",class:"gcb-img-btn",text:"\u2B07 .txt",onClick:()=>{let E=document.createElement("a"),M=URL.createObjectURL(new Blob([P],{type:"text/plain"}));E.href=M,E.download=`revealed-data-${Date.now()}.txt`,E.click(),setTimeout(()=>URL.revokeObjectURL(M),1e3)}}),s("span",{class:"gcb-usage-pill",text:"\u{1F5A5}\uFE0F Local \xB7 0 tok"})])])),r.appendChild(s("div",{class:"gcb-op-el-card"},[s("pre",{class:"gcb-api-run-out",text:String(P||"").slice(0,5e3)})])),y.appendChild(r),T.appendChild(y),C()}var Ra={builtAt:"2026-12-15T12:18:07.872Z",builtShort:"17:48:07"};(function(){"use strict";let T=typeof location<"u"&&location.protocol!=="chrome-extension:";if(T&&!window.__tdmInjectedChatbot)return;if(window.__multiAiWidgetInjectedV3){window.dispatchEvent(new CustomEvent("tdm:open-chatbot"));return}window.__multiAiWidgetInjectedV3=!0;let m=[{id:"teams",icon:"\u{1F4BC}",name:"Teams",title:"Format for Microsoft Teams",prefix:`Format the following into a crisp Microsoft Teams message. Use bold topic headlines, 3-5 concise bullet points, key takeaways, and explicit action items with [@Owner] and [Target Date]:

`,placeholder:"[Paste notes/updates to format for Teams...]"},{id:"mail",icon:"\u2709\uFE0F",name:"Mail",title:"Professional Corporate Email",prefix:`Draft a polished, professional email based on the following notes. Include: 1) A clear Subject Line, 2) Professional Greeting, 3) Executive Summary / Purpose, 4) Structured Body with bullet points, 5) Clear Call to Action / Next Steps, and 6) Formal Sign-off:

`,placeholder:"[Paste message/notes to draft into a professional email...]"},{id:"official",icon:"\u{1F3DB}\uFE0F",name:"Official",title:"Executive & Formal Brief",prefix:`Format the following into an official documentation brief / executive memo. Structure with standard headers: Executive Summary, Background & Business Context, Core Analysis & Findings, Risk & Impact Assessment, and Recommendations / Sign-off:

`,placeholder:"[Paste briefing context to format officially...]"},{id:"format",icon:"\u270D\uFE0F",name:"Check Format",title:"Proofread & Review Formatting",prefix:`Review, proofread, and professionally reformat the following text. Fix grammatical, spelling, and punctuation errors. Organize into clean Markdown headings, structured tables, or bullet lists to maximize clarity and readability while preserving exact meaning:

`,placeholder:"[Paste raw text to proofread and format...]"},{id:"table",icon:"\u{1F4CA}",name:"Table",title:"Comparative Markdown Table",prefix:`Analyze and organize the following information into a structured Markdown Table with clear columns (e.g., Item, Status/Value, Key Details, Impact), proper column alignments, and a concise takeaway below:

`,placeholder:"[Paste data/topics to compare in a table...]"},{id:"diagram",icon:"\u{1F4D0}",name:"Diagram",title:"Mermaid Flowchart / Sequence",prefix:"Explain and visualize the following architecture or workflow using a clean Mermaid diagram (```mermaid ... ``` flowchart TD or sequenceDiagram). Provide a step-by-step breakdown below it:\n\n",placeholder:"[Describe the workflow or architecture to diagram...]"},{id:"image",icon:"\u{1F3A8}",name:"Image Gen",title:"Generate Image / Visual Asset",prefix:"/image ",placeholder:"a futuristic cyberpunk neural interface with glowing holograms..."},{id:"audit",icon:"\u26A1",name:"Code Audit",title:"Security & Bug Audit",prefix:`Perform a thorough code review on the following. Identify OWASP security risks, performance bottlenecks, and potential runtime bugs. Provide the refactored code and explanations:

`,placeholder:"[Paste code or network payload to audit...]"},{id:"data-tools",icon:"\u26A1",name:"Live Data Tools",title:"Zero-Key APIs: Gold, Crypto, Weather, AQI, FX, Quakes, Holidays, Research, npm, CVEs",prefix:`GOLD PRICE TODAY

[Or try: /gold, /weather Bengaluru, /crypto btc inr, /fx USD to INR, /aqi, /earthquake, /holidays, /npm express, /pypi requests, /research ai, /cve, /hn, /wiki]`,placeholder:"e.g. GOLD PRICE TODAY, /weather Bengaluru, /crypto btc inr, /fx USD INR..."}],P={activeProvider:"gemini",includeMemory:!0,autoRag:!0,webSearch:!1,theme:"cyber-cyan",keys:{gemini:"",groq:"",openai:"",copilot:"",ollama:"http://localhost:11434",custom:""},endpoints:{copilot:St,custom:""},customEndpoints:[],connectorKeys:{alphaVantage:"",newsApi:"",fred:""},models:{gemini:"gemini-3.8-flash",groq:"qwen/qwen3.8-27b",openai:"gpt-4o-mini",copilot:"gpt-4o",ollama:"llama3.2",custom:"gpt-4o-mini"},systemPrompt:"You are STARAGENT, an expert assistant equipped with live real-time internet search, zero-key data connectors (Gold, Currency FX, Crypto, Weather, Air Quality, Earthquakes, Holidays, openFDA, Research, npm, PyPI, CISA CVEs, World Bank, Wikipedia), and a Document Vault RAG store. Answer accurately using verified real-time data, citing sources with markdown links [Title](URL). Never claim to lack real-time or internet access.",rateLimitPerMin:20,dailyLimit:2e3,voicePauseSec:.7};function C(t){return new Promise(e=>{try{if(typeof chrome<"u"&&chrome.storage&&chrome.storage.local)chrome.storage.local.get(t,a=>e(a?.[t]??null));else{let a=localStorage.getItem(t);e(a?JSON.parse(a):null)}}catch{e(null)}})}function y(t,e){return new Promise(a=>{try{typeof chrome<"u"&&chrome.storage&&chrome.storage.local?chrome.storage.local.set({[t]:e},a):(localStorage.setItem(t,JSON.stringify(e)),a())}catch{a()}})}let r={...P},E=[],M=null,$=[],I={day:"",requestsToday:0,tokensToday:0,allTimeRequests:0,allTimeTokens:0,minuteTimestamps:[]},L={},Q="all",de="today",J=!1,we=new Set(["a","about","above","after","again","against","all","am","an","and","any","are","aren","as","at","be","because","been","before","being","below","between","both","but","by","can","could","did","do","does","doing","down","during","each","few","for","from","further","had","has","have","having","he","her","here","hers","herself","him","himself","his","how","i","if","in","into","is","it","its","itself","just","me","more","most","my","myself","no","nor","not","now","of","off","on","once","only","or","other","our","ours","ourselves","out","over","own","same","she","should","so","some","such","than","that","the","their","theirs","them","themselves","then","there","these","they","this","those","through","to","too","under","until","up","very","was","we","were","what","when","where","which","while","who","whom","why","with","would","you","your"]);function N(t,e,a){if(!t||!t.trim())return[];let i=[],d=(a||"").toLowerCase();if(d.endsWith(".md")||d.endsWith(".txt")){let p=t.split(/(?=^#{1,3}\s+)/m);for(let c of p){let b=c.trim();if(b)if(b.length>500){let v=b.split(/\n\s*\n/);for(let B of v){let q=B.trim();q&&i.push(q)}}else i.push(b)}}else if(d.endsWith(".json"))try{let p=JSON.parse(t);Array.isArray(p)?p.forEach((c,b)=>{i.push(`[Item ${b+1}]: `+JSON.stringify(c))}):typeof p=="object"&&p!==null?Object.entries(p).forEach(([c,b])=>{i.push(`[Key: ${c}]: `+(typeof b=="object"?JSON.stringify(b):String(b)))}):i.push(t)}catch{i.push(...t.split(/\n\s*\n/).filter(Boolean))}else i.push(...t.split(/\n\s*\n/).filter(Boolean));let h=[];for(let p=0;p<i.length;p++){let c=i[p].trim();if(!c)continue;let b=c.length>450?c.slice(0,450)+"...":c;h.push({id:`${e}_chk_${p}`,docId:e,docName:a,text:b,tokens:Math.ceil(b.length/4)})}return h}function O(t,e=2){if(!$||$.length===0||!t||!t.trim())return[];let a=t.toLowerCase().replace(/[^a-z0-9_\-\/\.]/g," "),i=a.split(/\s+/).filter(p=>p.length>2&&!we.has(p));if(i.length===0)return[];let d=[];if($.forEach(p=>{Array.isArray(p.chunks)&&d.push(...p.chunks)}),d.length===0)return[];let h=[];for(let p of d){let c=p.text.toLowerCase(),b=0;a.length>5&&c.includes(a)&&(b+=20);for(let v of i)c.includes(v)&&(b+=6);p.docName&&i.some(v=>p.docName.toLowerCase().includes(v))&&(b+=5),b>0&&h.push({chunk:p,score:b})}return h.sort((p,c)=>c.score-p.score),h.slice(0,e).map(p=>p.chunk)}async function $e(){let t=await C(_e.CONFIG);t&&(r={...P,...t,keys:{...P.keys,...t.keys||{}},endpoints:{...P.endpoints,...t.endpoints||{}},connectorKeys:{...P.connectorKeys,...t.connectorKeys||{}},models:{...P.models,...t.models||{}},customEndpoints:Array.isArray(t.customEndpoints)?t.customEndpoints:[]});let e=await C(_e.SESSIONS);Array.isArray(e)&&(E=e),M=await C(_e.ACTIVE);let a=await C(_e.DOCS);Array.isArray(a)&&($=a);let i=await C(_e.USAGE);i&&(I=i);let d=await C(_e.USAGE_LOGS);d&&typeof d=="object"&&(L=d),fs()}function ae(){return y(_e.CONFIG,r)}function re(){y(_e.SESSIONS,E)}function Y(){y(_e.DOCS,$)}function he(){y(_e.USAGE,I)}function Ue(t){let e=t?new Date(t):new Date;return e.getFullYear()+"-"+String(e.getMonth()+1).padStart(2,"0")+"-"+String(e.getDate()).padStart(2,"0")}function Pe(t){let e=new Date(t||Date.now());e.setHours(0,0,0,0),e.setDate(e.getDate()+4-(e.getDay()||7));let a=new Date(e.getFullYear(),0,1),i=Math.ceil(((e-a)/864e5+1)/7);return e.getFullYear()+"-W"+String(i).padStart(2,"0")}function ke(t){let e=new Date(t||Date.now());return e.getFullYear()+"-"+String(e.getMonth()+1).padStart(2,"0")}function xe(t){if(!t)return"Unknown Date";try{let e=t.split("-");if(e.length===3)return new Date(Number(e[0]),Number(e[1])-1,Number(e[2])).toLocaleDateString(void 0,{weekday:"short",month:"short",day:"numeric",year:"numeric"})}catch{}return t}function Le(t){if(!t)return"Unknown Month";try{let e=t.split("-");if(e.length===2)return new Date(Number(e[0]),Number(e[1])-1,1).toLocaleDateString(void 0,{month:"long",year:"numeric"})}catch{}return t}function ce(t){try{let p=function(H,G,ie="rect"){if(H=H.trim(),!d.has(H))d.set(H,{id:H,label:G?G.trim():H,shape:ie});else if(G){let W=d.get(H);W.label=G.trim(),ie!=="rect"&&(W.shape=ie)}return d.get(H)},c=function(H){let G=H.trim(),ie=G,W="rect";if(G.includes("[")&&G.endsWith("]")){let j=G.indexOf("[");ie=G.slice(j+1,-1),G=G.slice(0,j).trim(),W="rect"}else if(G.includes("{")&&G.endsWith("}")){let j=G.indexOf("{");ie=G.slice(j+1,-1),G=G.slice(0,j).trim(),W="diamond"}else if(G.includes("(")&&G.endsWith(")")){let j=G.indexOf("(");ie=G.slice(j+1,-1),G=G.slice(0,j).trim(),W="round"}return{id:G||ie,label:ie||G,shape:W}},e=t.split(`
`).map(H=>H.trim()).filter(Boolean),a="TD",i=e[0]||"";if(/^(graph|flowchart)\s+(TD|TB|LR|RL)/i.test(i)){let H=i.match(/^(?:graph|flowchart)\s+(TD|TB|LR|RL)/i);H&&(a=H[1].toUpperCase())}let d=new Map,h=[];for(let H=0;H<e.length;H++){let G=e[H];if(/^(graph|flowchart|subgraph|end)\b/i.test(G))continue;let ie=G.match(/(-->|---|-.->|==>|->)/);if(ie){let W=ie[0],j=G.split(W),be=(j[0]||"").trim(),pe=(j.slice(1).join(W)||"").trim(),Ee="",ze=pe.match(/^\|([^|]+)\|\s*(.*)$/);ze&&(Ee=ze[1].trim(),pe=ze[2].trim());let pt=c(be),qe=c(pe);pt.id&&qe.id&&(p(pt.id,pt.label,pt.shape),p(qe.id,qe.label,qe.shape),h.push({from:pt.id,to:qe.id,label:Ee}))}else{let W=c(G);W.id&&p(W.id,W.label,W.shape)}}if(d.size===0)return null;let b=new Map,v=new Map;d.forEach((H,G)=>v.set(G,0)),h.forEach(H=>v.set(H.to,(v.get(H.to)||0)+1));let B=[];if(d.forEach((H,G)=>{v.get(G)===0&&(b.set(G,0),B.push(G))}),B.length===0&&d.size>0){let H=d.keys().next().value;b.set(H,0),B.push(H)}for(;B.length>0;){let H=B.shift(),G=b.get(H)||0;h.filter(ie=>ie.from===H).forEach(ie=>{let W=b.get(ie.to);(W===void 0||W<G+1)&&(b.set(ie.to,G+1),B.push(ie.to))})}d.forEach((H,G)=>{b.has(G)||b.set(G,0)});let q=[];b.forEach((H,G)=>{for(;q.length<=H;)q.push([]);q[H].push(G)});let z=a==="LR"||a==="RL",S=140,k=46,U=z?80:35,V=z?25:55,oe=0;q.forEach(H=>{H.length>oe&&(oe=H.length)});let te=z?q.length*(S+U)+60:oe*(S+U)+60,ne=z?oe*(k+V)+60:q.length*(k+V)+60,tt=new Map;q.forEach((H,G)=>{H.forEach((ie,W)=>{let j,be;z?(j=30+G*(S+U),be=(ne-(H.length*(k+V)-V))/2+W*(k+V)):(j=(te-(H.length*(S+U)-U))/2+W*(S+U),be=30+G*(k+V)),tt.set(ie,{x:j,y:be,cx:j+S/2,cy:be+k/2})})});let ve=`<svg viewBox="0 0 ${Math.max(te,340)} ${Math.max(ne,160)}" class="gcb-diagram-svg" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="gcbArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--gcb-primary, #00f0ff)"/>
    </marker>
    <filter id="gcbNeonGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="0" stdDeviation="3" flood-color="var(--gcb-primary, #00f0ff)" flood-opacity="0.35"/>
    </filter>
  </defs>`;return h.forEach(H=>{let G=tt.get(H.from),ie=tt.get(H.to);if(!G||!ie)return;let W,j,be,pe;z?(W=G.x+S,j=G.cy,be=ie.x,pe=ie.cy):(W=G.cx,j=G.y+k,be=ie.cx,pe=ie.y);let Ee=(W+be)/2,ze=(j+pe)/2,pt=z?`M ${W} ${j} C ${Ee} ${j}, ${Ee} ${pe}, ${be} ${pe}`:`M ${W} ${j} C ${W} ${ze}, ${be} ${ze}, ${be} ${pe}`;if(ve+=`
  <path d="${pt}" fill="none" stroke="var(--gcb-primary, #00f0ff)" stroke-width="2" stroke-opacity="0.85" marker-end="url(#gcbArrow)"/>`,H.label){let qe=Math.max(H.label.length*7+10,32);ve+=`
  <rect x="${Ee-qe/2}" y="${ze-9}" width="${qe}" height="18" rx="4" fill="#090d18" stroke="rgba(0, 240, 255, 0.4)" stroke-width="1"/>`,ve+=`
  <text x="${Ee}" y="${ze+4}" fill="#94a3b8" font-size="10" font-family="'Consolas', monospace" font-weight="600" text-anchor="middle">${K(H.label)}</text>`}}),d.forEach((H,G)=>{let ie=tt.get(G);if(!ie)return;let{x:W,y:j,cx:be,cy:pe}=ie;if(H.shape==="diamond"){let ze=`${be},${j-4} ${W+S+6},${pe} ${be},${j+k+4} ${W-6},${pe}`;ve+=`
  <polygon points="${ze}" fill="#0b1120" stroke="#f59e0b" stroke-width="2" filter="url(#gcbNeonGlow)"/>`}else H.shape==="round"?ve+=`
  <rect x="${W}" y="${j}" width="${S}" height="${k}" rx="14" fill="#0b1120" stroke="#8b5cf6" stroke-width="2" filter="url(#gcbNeonGlow)"/>`:ve+=`
  <rect x="${W}" y="${j}" width="${S}" height="${k}" rx="8" fill="#0b1120" stroke="var(--gcb-primary, #00f0ff)" stroke-width="2" filter="url(#gcbNeonGlow)"/>`;let Ee=H.label.length>20?H.label.slice(0,19)+"\u2026":H.label;ve+=`
  <text x="${be}" y="${pe+4}" fill="#f8fafc" font-size="11" font-weight="600" font-family="'Consolas', monospace" text-anchor="middle">${K(Ee)}</text>`}),ve+=`
</svg>`,ve}catch{return null}}function Ce(t){try{let e=t.split(`
`).map(z=>z.trim()).filter(Boolean),a=[],i=[];for(let z of e){if(/^sequenceDiagram/i.test(z))continue;let S=z.match(/^participant\s+([a-zA-Z0-9_-]+)/i);if(S){a.includes(S[1])||a.push(S[1]);continue}let k=z.match(/([a-zA-Z0-9_-]+)\s*(->>|-->>|->)\s*([a-zA-Z0-9_-]+)\s*:\s*(.*)/);if(k){let U=k[1].trim(),V=k[3].trim();a.includes(U)||a.push(U),a.includes(V)||a.push(V),i.push({from:U,to:V,text:k[4].trim(),isDotted:k[2].includes("--")})}}if(a.length===0||i.length===0)return null;let d=100,h=32,p=80,c=a.length*(d+p)+40,b=46,v=60+i.length*b+60,B=new Map;a.forEach((z,S)=>{B.set(z,40+S*(d+p))});let q=`<svg viewBox="0 0 ${c} ${v}" class="gcb-diagram-svg" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="gcbSeqArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--gcb-primary, #00f0ff)"/>
    </marker>
  </defs>`;return a.forEach(z=>{let S=B.get(z)+d/2;q+=`
  <line x1="${S}" y1="45" x2="${S}" y2="${v-45}" stroke="#334155" stroke-width="1.5" stroke-dasharray="4 4"/>`,q+=`
  <rect x="${B.get(z)}" y="12" width="${d}" height="${h}" rx="6" fill="#0d1424" stroke="var(--gcb-primary, #00f0ff)" stroke-width="1.5"/>`,q+=`
  <text x="${S}" y="32" fill="#f8fafc" font-size="11" font-family="'Consolas', monospace" font-weight="700" text-anchor="middle">${K(z)}</text>`,q+=`
  <rect x="${B.get(z)}" y="${v-44}" width="${d}" height="${h}" rx="6" fill="#0d1424" stroke="var(--gcb-primary, #00f0ff)" stroke-width="1.5"/>`,q+=`
  <text x="${S}" y="${v-24}" fill="#f8fafc" font-size="11" font-family="'Consolas', monospace" font-weight="700" text-anchor="middle">${K(z)}</text>`}),i.forEach((z,S)=>{let k=(B.get(z.from)||0)+d/2,U=(B.get(z.to)||0)+d/2,V=65+S*b,oe=(k+U)/2;q+=`
  <line x1="${k}" y1="${V}" x2="${U}" y2="${V}" stroke="var(--gcb-primary, #00f0ff)" stroke-width="1.8" ${z.isDotted?'stroke-dasharray="4 3"':""} marker-end="url(#gcbSeqArrow)"/>`,z.text&&(q+=`
  <rect x="${oe-(z.text.length*3.5+8)}" y="${V-14}" width="${z.text.length*7+16}" height="14" rx="3" fill="#090d18" opacity="0.9"/>`,q+=`
  <text x="${oe}" y="${V-3}" fill="#38bdf8" font-size="10" font-family="'Consolas', monospace" font-weight="600" text-anchor="middle">${K(z.text)}</text>`)}),q+=`
</svg>`,q}catch{return null}}function ye(t){if(/^sequenceDiagram/i.test(t.trim())){let e=Ce(t);if(e)return e}return ce(t)}function Fe(t){let e=t.split(`
`),a=[],i=[],d=0;function h(c){let b=(c||"").trim();return b.startsWith("|")&&b.endsWith("|")&&b.includes("|",1)}function p(c){let b=(c||"").trim();return/^\|(\s*:?-+:?\s*\|)+$/.test(b)}for(;d<e.length;)if(h(e[d])&&d+1<e.length&&p(e[d+1])){let c=[e[d],e[d+1]];for(d+=2;d<e.length&&h(e[d]);)c.push(e[d]),d++;let b=c[0].trim().slice(1,-1).split("|").map(S=>S.trim()),B=c[1].trim().slice(1,-1).split("|").map(S=>S.trim()).map(S=>S.startsWith(":")&&S.endsWith(":")?"center":S.endsWith(":")?"right":"left"),q=[];for(let S=2;S<c.length;S++){let k=c[S].trim().slice(1,-1).split("|").map(U=>U.trim());q.push(k)}let z=a.length;a.push({headers:b,aligns:B,rows:q,raw:c.join(`
`)}),i.push(`\0TABLE${z}\0`)}else i.push(e[d]),d++;return{text:i.join(`
`),tables:a}}function at(t){if(!t)return"";let e=[],a=t.replace(/```(\w*)\n?([\s\S]*?)```/g,(z,S,k)=>{let U=e.length;return e.push({lang:(S||"").toLowerCase(),code:k.replace(/\n$/,"")}),"\0CODE"+U+"\0"}),i=Fe(a);a=i.text;let d=i.tables;a=K(a);let h=a.split(`
`),p=[],c=null;function b(){c&&(p.push("</"+c+">"),c=null)}for(let z=0;z<h.length;z++){let S=h[z];if(/^\u0000(CODE|TABLE)\d+\u0000$/.test(S.trim())){b(),p.push(S.trim());continue}let k=S.match(/^>\s*\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\s*(.*)$/i);if(k){b();let ne=k[1].toUpperCase(),ve={NOTE:"\u2139\uFE0F",TIP:"\u{1F4A1}",WARNING:"\u26A0\uFE0F",IMPORTANT:"\u{1F6A8}",CAUTION:"\u{1F6D1}"}[ne]||"\u2139\uFE0F",H=ot(k[2]);p.push(`<div class="gcb-callout gcb-callout-${ne.toLowerCase()}"><span class="gcb-callout-icon">${ve}</span><div class="gcb-callout-content"><strong>${ne}:</strong> ${H}</div></div>`);continue}if(S.startsWith("&gt; ")||S.startsWith("> ")){b();let ne=ot(S.replace(/^(&gt;|>)\s?/,""));p.push(`<blockquote class="gcb-quote">${ne}</blockquote>`);continue}let U=S.match(/^(#{1,6})\s+(.+)$/);if(U){b();let ne=U[1].length;p.push(`<h${ne} class="gcb-h${ne}">${ot(U[2])}</h${ne}>`);continue}if(/^(-{3,}|\*{3,}|_{3,})$/.test(S.trim())){b(),p.push('<hr class="gcb-divider" />');continue}let V=S.match(/^\s*[-*]\s+\[([ xX])\]\s+(.+)$/);if(V){c!=="ul"&&(b(),p.push('<ul class="gcb-list gcb-task-list">'),c="ul");let ne=V[1].toLowerCase()==="x";p.push(`<li class="gcb-task-item"><span class="gcb-task-chk ${ne?"done":""}">${ne?"\u2611":"\u2610"}</span> <span>${ot(V[2])}</span></li>`);continue}let oe=S.match(/^\s*[-*]\s+(.+)$/);if(oe){c!=="ul"&&(b(),p.push('<ul class="gcb-list">'),c="ul"),p.push("<li>"+ot(oe[1])+"</li>");continue}let te=S.match(/^\s*\d+\.\s+(.+)$/);if(te){c!=="ol"&&(b(),p.push('<ol class="gcb-list">'),c="ol"),p.push("<li>"+ot(te[1])+"</li>");continue}if(b(),S.trim()===""){p.push("");continue}p.push(ot(S))}b();let v="",B=[],q=()=>{B.length&&(v+=`<p class="gcb-p">${B.join("<br>")}</p>
`,B=[])};for(let z=0;z<p.length;z++){let S=p[z];if(S===""){q();continue}/^<(\/?)(h[1-6]|ul|ol|li|blockquote|div|hr)|\u0000(CODE|TABLE)\d+\u0000/.test(S)?(q(),v+=S+`
`):B.push(S)}return q(),v=v.replace(/\u0000TABLE(\d+)\u0000/g,(z,S)=>{let k=d[parseInt(S,10)];return k?`<div class="gcb-table-card" data-table-raw="${encodeURIComponent(k.raw)}">
                <div class="gcb-table-header">
                    <div class="gcb-table-title">
                        <span class="gcb-table-icon">\u{1F4CA}</span>
                        <span class="gcb-table-badge">DATA TABLE</span>
                        <span class="gcb-table-dim">${k.rows.length} rows \xD7 ${k.headers.length} cols</span>
                    </div>
                    <div class="gcb-table-actions">
                        <button class="gcb-table-btn" type="button" data-act="copy-csv">\u{1F4CB} CSV</button>
                        <button class="gcb-table-btn" type="button" data-act="copy-md">\u{1F4CB} MD</button>
                    </div>
                </div>
                <div class="gcb-table-scroll">
                    <table class="gcb-table">
                        <thead>
                            <tr>${k.headers.map((V,oe)=>`<th style="text-align:${k.aligns[oe]||"left"}">${ot(V)}</th>`).join("")}</tr>
                        </thead>
                        <tbody>
                            ${k.rows.map(V=>`<tr>${V.map((oe,te)=>`<td style="text-align:${k.aligns[te]||"left"}">${ot(oe)}</td>`).join("")}</tr>`).join("")}
                        </tbody>
                    </table>
                </div>
            </div>`:""}),v=v.replace(/\u0000CODE(\d+)\u0000/g,(z,S)=>{let k=e[parseInt(S,10)];if(!k)return"";let U=k.lang,V=k.code;return U==="mermaid"||U==="diagram"?`<div class="gcb-diagram-card">
                    <div class="gcb-diagram-header">
                        <div class="gcb-diagram-title">
                            <span class="gcb-diagram-icon">\u{1F4D0}</span>
                            <span class="gcb-diagram-badge">MERMAID DIAGRAM</span>
                        </div>
                        <div class="gcb-diagram-tabs">
                            <button class="gcb-diagram-tab active" data-tab="visual">\u{1F441}\uFE0F Visual</button>
                            <button class="gcb-diagram-tab" data-tab="source">\u{1F4C4} Code</button>
                            <button class="gcb-diagram-tab" data-act="copy-diagram">\u{1F4CB} Copy</button>
                        </div>
                    </div>
                    <div class="gcb-diagram-visual">${ye(V)||'<div class="gcb-diagram-fallback"><p>Diagram structure:</p><pre>'+K(V)+"</pre></div>"}</div>
                    <div class="gcb-diagram-source" style="display:none;"><pre><code>${K(V)}</code></pre></div>
                </div>`:U==="svg"||V.trim().startsWith("<svg")?`<div class="gcb-svg-card">
                    <div class="gcb-svg-header">
                        <span class="gcb-svg-badge">\u{1F3A8} DIGITAL VECTOR GRAPHIC (SVG)</span>
                        <div class="gcb-svg-actions">
                            <button class="gcb-svg-btn" data-act="download-svg">\u{1F4BE} Download</button>
                            <button class="gcb-svg-btn" data-act="copy-svg">\u{1F4CB} Copy</button>
                        </div>
                    </div>
                    <div class="gcb-svg-canvas">${V}</div>
                </div>`:`<div class="gcb-code-box">
                <div class="gcb-code-header">
                    <span class="gcb-code-lang">${K(U||"CODE")}</span>
                    <button class="gcb-code-copy" type="button">\u{1F4CB} Copy</button>
                </div>
                <pre><code>${K(V)}</code></pre>
            </div>`}),v}let Me=document.createElement("div");Me.id="groq-chat-widget-host",Me.style.cssText="all: initial; position: fixed; z-index: 2147483647;",document.documentElement.appendChild(Me);let me=Me.attachShadow({mode:"open"}),bt=document.createElement("style");bt.textContent=`
        :host {
            --gcb-primary: #00f0ff;
            --gcb-primary-glow: rgba(0, 240, 255, 0.35);
            --gcb-secondary: #6366f1;
            --gcb-accent: #38bdf8;
            --gcb-neon: #00f0ff;
            --gcb-bg: rgba(8, 12, 22, 0.97);
            --gcb-card-bg: rgba(13, 20, 36, 0.92);
            --gcb-border: rgba(0, 240, 255, 0.22);
            --gcb-text: #f8fafc;
            --gcb-muted: #94a3b8;
        }

        .gcb-panel[data-theme="matrix-green"] {
            --gcb-primary: #10b981;
            --gcb-primary-glow: rgba(16, 185, 129, 0.4);
            --gcb-secondary: #059669;
            --gcb-accent: #34d399;
            --gcb-neon: #10b981;
            --gcb-border: rgba(16, 185, 129, 0.3);
        }

        .gcb-panel[data-theme="neon-violet"] {
            --gcb-primary: #a855f7;
            --gcb-primary-glow: rgba(168, 85, 247, 0.4);
            --gcb-secondary: #ec4899;
            --gcb-accent: #c084fc;
            --gcb-neon: #d946ef;
            --gcb-border: rgba(168, 85, 247, 0.3);
        }

        * { margin: 0; padding: 0; box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }

        @keyframes gcbPulse {
            0% { box-shadow: 0 0 0 0 var(--gcb-primary-glow), 0 12px 28px -6px rgba(0, 0, 0, 0.5); }
            70% { box-shadow: 0 0 0 16px rgba(0, 240, 255, 0), 0 12px 28px -6px rgba(0, 0, 0, 0.5); }
            100% { box-shadow: 0 0 0 0 rgba(0, 240, 255, 0), 0 12px 28px -6px rgba(0, 0, 0, 0.5); }
        }
        @keyframes gcbFadeUp {
            from { opacity: 0; transform: translateY(14px) scale(0.98); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes gcbBounce {
            0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
            40% { transform: translateY(-6px); opacity: 1; }
        }
        @keyframes gcbMsgDelete {
            0% { opacity: 1; transform: scale(1); max-height: 400px; margin-bottom: 12px; }
            50% { opacity: 0; transform: scale(0.95); }
            100% { opacity: 0; transform: scale(0.9); max-height: 0; margin-bottom: 0; padding-top: 0; padding-bottom: 0; }
        }
        @keyframes gcbPingWave {
            0% { transform: scale(0.9); opacity: 0.8; }
            50% { transform: scale(1.4); opacity: 0; }
            100% { transform: scale(0.9); opacity: 0; }
        }
        @keyframes gcbScanline {
            0% { background-position: 0 0; }
            100% { background-position: 0 100%; }
        }
        @keyframes gcbDataBeam {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(350%); }
        }
        @keyframes gcbEqBar {
            0%, 100% { transform: scaleY(0.3); opacity: 0.55; }
            50% { transform: scaleY(1); opacity: 1; }
        }
        @keyframes gcbHudSpin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
        @keyframes gcbHudSpinRev {
            0% { transform: rotate(360deg); }
            100% { transform: rotate(0deg); }
        }
        @keyframes gcbShimmerSweep {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
        }

        .gcb-toggle { display: none !important; }

        .gcb-panel {
            --gcb-font-size: 13.5px;
            position: fixed; bottom: clamp(16px, 4dvh, 72px); right: clamp(12px, 2vw, 24px);
            width: clamp(330px, 34vw, 540px); max-width: calc(100vw - 24px);
            height: clamp(460px, 78dvh, 760px); max-height: calc(100dvh - 32px);
            container-type: inline-size;
            background: var(--gcb-bg);
            background-image: radial-gradient(rgba(0, 240, 255, 0.06) 1px, transparent 1px);
            background-size: 22px 22px;
            backdrop-filter: blur(28px) saturate(190%);
            border-radius: 20px; border: 1px solid var(--gcb-border);
            box-shadow: 0 28px 75px -12px rgba(0, 0, 0, 0.95), 0 0 35px var(--gcb-primary-glow);
            display: flex; flex-direction: column; overflow: hidden; opacity: 0; visibility: hidden;
            transform: translateY(20px) scale(0.96); transition: opacity 0.28s ease, transform 0.3s cubic-bezier(0.16, 1, 0.3, 1); pointer-events: none;
        }
        .gcb-panel.resizing { transition: none !important; user-select: none; }
        .gcb-panel.standalone {
            inset: 0 !important; width: 100vw !important; height: 100dvh !important;
            max-width: 100vw !important; max-height: 100dvh !important; border-radius: 0 !important; border: none !important;
        }
        .gcb-panel.standalone .gcb-overlay { border-radius: 0; }
        /* Drag-to-Resize Handles */
        .gcb-resize-handle { position: absolute; z-index: 40; touch-action: none; }
        .gcb-resize-w { left: 0; top: 14px; bottom: 14px; width: 6px; cursor: ew-resize; }
        .gcb-resize-h { top: 0; left: 14px; right: 14px; height: 6px; cursor: ns-resize; }
        .gcb-resize-nw { left: 0; top: 0; width: 14px; height: 14px; cursor: nwse-resize; }
        .gcb-resize-handle:hover { background: rgba(0, 240, 255, 0.25); }
        .gcb-panel.docked .gcb-resize-h,
        .gcb-panel.docked .gcb-resize-nw,
        .gcb-panel.minimized .gcb-resize-handle,
        .gcb-panel.standalone .gcb-resize-handle { display: none; }
        .gcb-font-select {
            background: rgba(15, 23, 42, 0.9); color: #cbd5e1; border: 1px solid var(--gcb-border);
            border-radius: 999px; padding: 2px 7px; font-size: 0.65rem; font-weight: 700; cursor: pointer; outline: none;
        }
        .gcb-font-select:hover, .gcb-font-select:focus { border-color: var(--gcb-primary); color: #fff; }
        .gcb-panel.docked {
            top: 0; bottom: 0; right: 0; height: 100dvh; max-height: 100dvh;
            width: clamp(340px, 34vw, 560px); border-radius: 0; border-right: none; border-top: none; border-bottom: none;
        }
        .gcb-panel.docked .gcb-overlay { border-radius: 0; }
        .gcb-icon-btn.active {
            background: rgba(0, 240, 255, 0.2); border-color: var(--gcb-primary); color: var(--gcb-primary);
        }
        /* Mode-scoped bottom bars: maximize chat stream height */
        .gcb-panel[data-mode="chat"] .gcb-quick-ops-dock,
        .gcb-panel[data-mode="chat"] .gcb-ops-drawer { display: none !important; }
        .gcb-panel[data-mode="operator"] .gcb-toolbar-row,
        .gcb-panel[data-mode="operator"] .gcb-context-chips { display: none !important; }
        .gcb-panel[data-mode="operator"] .gcb-quick-ops-dock { display: flex; }
        .gcb-panel.open { opacity: 1; visibility: visible; transform: translateY(0) scale(1); pointer-events: all; }
        
        /* Minimized State */
        .gcb-panel.minimized {
            height: 58px !important; min-height: 58px !important; max-height: 58px !important;
            border-radius: 14px !important; box-shadow: 0 8px 28px rgba(0,0,0,0.7) !important;
        }
        .gcb-panel.minimized .gcb-messages,
        .gcb-panel.minimized .gcb-templates-dropdown,
        .gcb-panel.minimized .gcb-active-tpl-bar,
        .gcb-panel.minimized .gcb-toolbar-row,
        .gcb-panel.minimized .gcb-input-area,
        .gcb-panel.minimized .gcb-input-extras,
        .gcb-panel.minimized .gcb-usage-bar,
        .gcb-panel.minimized .gcb-tab-bar,
        .gcb-panel.minimized .gcb-context-chips,
        .gcb-panel.minimized .gcb-quick-ops-dock,
        .gcb-panel.minimized .gcb-ops-drawer,
        .gcb-panel.minimized .gcb-overlay {
            display: none !important;
        }
        .gcb-panel.minimized .gcb-header {
            padding: 10px 14px !important;
            border-bottom: none !important;
        }

        .gcb-bubble, .gcb-messages, .gcb-code-box, .gcb-table-card, .gcb-diagram-card {
            user-select: text !important;
            -webkit-user-select: text !important;
        }

        /* Digital HUD Header */
        .gcb-header {
            display: flex; align-items: center; justify-content: space-between; padding: 10px 14px;
            gap: 8px; flex-wrap: wrap;
            background: linear-gradient(180deg, rgba(15, 23, 42, 0.98), rgba(8, 12, 22, 0.95));
            border-bottom: 1px solid var(--gcb-border); flex-shrink: 0;
            cursor: grab; user-select: none;
        }
        .gcb-header:active { cursor: grabbing; }
        .gcb-header-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
        
        .gcb-status-wrap { position: relative; width: 10px; height: 10px; display: flex; align-items: center; justify-content: center; }
        .gcb-status-dot { width: 8px; height: 8px; background: #10b981; border-radius: 50%; box-shadow: 0 0 8px #10b981; }
        .gcb-status-ping { position: absolute; inset: -2px; border-radius: 50%; border: 1.5px solid #10b981; animation: gcbPingWave 2s infinite; }

        .gcb-title-area { display: flex; flex-direction: column; gap: 2px; }
        .gcb-header h3 {
            font-size: 0.94rem; font-weight: 800; letter-spacing: -0.01em;
            background: linear-gradient(135deg, #ffffff 30%, var(--gcb-primary) 100%);
            -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        }
        .gcb-header-sub { font-size: 0.62rem; color: #64748b; font-family: monospace; letter-spacing: 0.04em; }

        .gcb-model-badge {
            font-size: 0.62rem; font-weight: 700; padding: 3px 8px;
            background: rgba(0, 240, 255, 0.08); border: 1px solid var(--gcb-border);
            border-radius: 40px; color: var(--gcb-primary); text-transform: uppercase; letter-spacing: 0.04em;
            font-family: monospace; white-space: nowrap; max-width: 140px; overflow: hidden; text-overflow: ellipsis;
        }

        .gcb-theme-pills { display: flex; gap: 3px; background: rgba(0, 0, 0, 0.3); padding: 2px; border-radius: 20px; border: 1px solid rgba(255, 255, 255, 0.08); }
        .gcb-theme-btn {
            background: transparent; border: none; padding: 2px 6px; border-radius: 12px;
            font-size: 0.6rem; font-weight: 700; cursor: pointer; color: #94a3b8; transition: all 0.2s;
        }
        .gcb-theme-btn.active {
            background: var(--gcb-primary); color: #050811; box-shadow: 0 0 8px var(--gcb-primary-glow);
        }

        .gcb-header-actions {
            display: flex; gap: 4px; align-items: center; position: relative;
            flex-wrap: nowrap; justify-content: flex-end; overflow-x: auto; scrollbar-width: none;
        }
        .gcb-header-actions::-webkit-scrollbar { display: none; }
        .gcb-auto-wrap { position: relative; display: inline-flex; align-items: center; }
        .gcb-auto-btn {
            background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.14);
            color: #e2e8f0; height: 28px; padding: 0 8px; border-radius: 8px; cursor: pointer;
            display: inline-flex; align-items: center; gap: 5px; font-size: 0.74rem; font-weight: 600;
            transition: all 0.2s ease; white-space: nowrap;
        }
        .gcb-auto-btn:hover { border-color: var(--gcb-primary); color: #fff; }
        .gcb-auto-btn.recording { border-color: #ef4444; color: #fecaca; background: rgba(239, 68, 68, 0.16); }
        .gcb-auto-btn.playing { border-color: var(--gcb-primary); color: #fff; background: rgba(56, 189, 248, 0.16); }
        .gcb-rec-dot { width: 7px; height: 7px; border-radius: 50%; background: #ef4444; animation: gcbPulse 1.1s ease-in-out infinite; }
        .gcb-ai-mode {
            display: inline-flex; align-items: center; gap: 4px; font-size: 0.68rem; font-weight: 600;
            padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(148, 163, 184, 0.25);
            background: rgba(148, 163, 184, 0.1); color: #94a3b8; white-space: nowrap;
        }
        .gcb-ai-mode.ai-active {
            border-color: rgba(56, 189, 248, 0.6); background: rgba(56, 189, 248, 0.16); color: #7dd3fc;
            box-shadow: 0 0 10px rgba(56, 189, 248, 0.35);
        }
        .gcb-ai-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
        .gcb-ai-mode.ai-active .gcb-ai-dot { animation: gcbPulse 0.9s ease-in-out infinite; }
        .gcb-mode-switch {
            display: inline-flex; background: rgba(15, 23, 42, 0.9); border: 1px solid var(--gcb-border);
            border-radius: 999px; padding: 2px; gap: 2px;
        }
        .gcb-mode-btn {
            border: none; background: transparent; color: #94a3b8; font-size: 0.66rem; font-weight: 700;
            padding: 2px 8px; border-radius: 999px; cursor: pointer; transition: all 0.15s ease;
        }
        .gcb-mode-btn.active {
            background: var(--gcb-primary); color: #050811; box-shadow: 0 0 8px var(--gcb-primary-glow);
        }
        @keyframes gcbPulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.8); } }
        .gcb-auto-menu {
            position: absolute; top: 32px; right: 0; min-width: 215px; z-index: 999;
            background: #0f172a; border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 10px;
            box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55); padding: 5px; display: none; flex-direction: column; gap: 2px;
        }
        .gcb-auto-menu.open { display: flex; }
        .gcb-auto-item {
            background: transparent; border: none; color: #e2e8f0; text-align: left;
            padding: 7px 10px; border-radius: 6px; font-size: 0.77rem; cursor: pointer;
            display: flex; align-items: center; gap: 7px; width: 100%;
        }
        .gcb-auto-item:hover:not(:disabled) { background: rgba(255, 255, 255, 0.08); color: #fff; }
        .gcb-auto-item:disabled { opacity: 0.4; cursor: not-allowed; }
        .gcb-auto-sep { height: 1px; background: rgba(148, 163, 184, 0.18); margin: 3px 4px; }
        .gcb-icon-btn {
            background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08);
            color: #94a3b8; width: 28px; height: 28px; border-radius: 8px; cursor: pointer;
            display: flex; align-items: center; justify-content: center; font-size: 0.82rem; transition: all 0.2s ease;
        }
        .gcb-icon-btn:hover {
            background: rgba(0, 240, 255, 0.15); border-color: var(--gcb-border); color: #f8fafc;
            transform: translateY(-1px); box-shadow: 0 0 10px var(--gcb-primary-glow);
        }

        /* Usage Status Bar */
        .gcb-usage-bar {
            position: relative; overflow: hidden;
            padding: 6px 14px; background: rgba(5, 8, 16, 0.85); border-bottom: 1px solid var(--gcb-border);
            display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;
            font-size: 0.66rem; color: #64748b; flex-shrink: 0;
            font-family: monospace;
        }
        .gcb-usage-bar.proc-active::after {
            content: ""; position: absolute; left: 0; bottom: 0; height: 2px; width: 32%;
            background: linear-gradient(90deg, transparent, var(--gcb-primary), var(--gcb-secondary), transparent);
            box-shadow: 0 0 10px var(--gcb-primary);
            animation: gcbDataBeam 1.25s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
        @media (max-width: 520px) {
            .gcb-panel { right: 6px; bottom: 8px; width: calc(100vw - 12px); height: calc(100dvh - 16px); max-height: calc(100dvh - 16px); border-radius: 14px; }
            .gcb-header { padding: 7px 10px; }
            .gcb-usage-bar { padding: 5px 10px; }
        }
        @container (max-width: 400px) {
            .gcb-theme-pills, .gcb-usage-pill { display: none; }
            .gcb-icon-btn { width: 25px; height: 25px; font-size: 0.76rem; }
            .gcb-messages { padding: 10px; gap: 9px; }
            .gcb-avatar { width: 24px; height: 24px; font-size: 0.7rem; }
            .gcb-msg-content-wrap { max-width: calc(100% - 30px); }
            .gcb-bubble { padding: 9px 11px; font-size: 0.81rem; }
            .gcb-msg-actions { opacity: 0.78; }
            .gcb-input-area { padding: 4px 8px 6px; gap: 5px; }
            .gcb-input-area input[type="text"] { padding: 8px 12px; font-size: 0.82rem; }
            .gcb-voice-pause input[type="range"] { width: 46px; }
            .gcb-send-btn { width: 32px; height: 32px; font-size: 0.9rem; }
            .gcb-op-img-grid { grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); }
        }
        .gcb-usage-pill {
            padding: 2px 8px; background: rgba(0, 240, 255, 0.06); border: 1px solid var(--gcb-border);
            border-radius: 14px; color: var(--gcb-accent); font-weight: 600;
        }

        /* Chat Messages Container */
        .gcb-messages {
            flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column;
            gap: 12px; scroll-behavior: smooth;
        }
        .gcb-messages::-webkit-scrollbar { width: 5px; }
        .gcb-messages::-webkit-scrollbar-track { background: rgba(5, 8, 16, 0.4); }
        .gcb-messages::-webkit-scrollbar-thumb { background: rgba(0, 240, 255, 0.25); border-radius: 10px; }
        .gcb-messages::-webkit-scrollbar-thumb:hover { background: var(--gcb-primary); }

        /* Message Rows */
        .gcb-msg {
            display: flex; gap: 8px; max-width: 96%; animation: gcbFadeUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            position: relative; group: msg;
        }
        .gcb-msg.gcb-msg-deleting { animation: gcbMsgDelete 0.25s forwards !important; }
        .gcb-msg.user { align-self: flex-end; flex-direction: row-reverse; }
        .gcb-msg.bot { align-self: flex-start; }

        .gcb-avatar {
            width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
            font-size: 0.78rem; flex-shrink: 0; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
        }
        .gcb-msg.user .gcb-avatar {
            background: linear-gradient(135deg, #0284c7, #0369a1); color: white;
            border: 1px solid rgba(56, 189, 248, 0.4);
        }
        .gcb-msg.bot .gcb-avatar {
            background: linear-gradient(135deg, #0f172a, #1e1b4b); color: var(--gcb-primary);
            border: 1px solid var(--gcb-border);
        }

        .gcb-msg-content-wrap { display: flex; flex-direction: column; gap: 3px; max-width: calc(100% - 38px); }

        .gcb-bubble {
            background: var(--gcb-card-bg); padding: 11px 14px; border-radius: 14px;
            font-size: var(--gcb-font-size); line-height: 1.55; color: #f1f5f9; border: 1px solid var(--gcb-border);
            word-break: break-word; box-shadow: 0 4px 18px rgba(0,0,0,0.4);
        }
        .gcb-msg.user .gcb-bubble {
            background: linear-gradient(135deg, rgba(2, 132, 199, 0.95), rgba(3, 105, 161, 0.95));
            border-color: rgba(56, 189, 248, 0.5); color: #ffffff; border-bottom-right-radius: 3px;
        }
        .gcb-msg.bot .gcb-bubble {
            border-left: 3px solid var(--gcb-primary); border-bottom-left-radius: 3px;
        }

        /* Message Floating Action Toolbar (Delete, Copy, Speak) */
        .gcb-msg-actions {
            display: flex; gap: 4px; opacity: 0.62; transition: opacity 0.2s ease, transform 0.2s ease;
            margin-top: 3px; align-self: flex-start;
        }
        .gcb-msg.user .gcb-msg-actions { align-self: flex-end; }
        .gcb-msg:hover .gcb-msg-actions, .gcb-msg:focus-within .gcb-msg-actions { opacity: 1; }

        .gcb-msg-act-btn {
            background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(148, 163, 184, 0.18);
            color: #94a3b8; font-size: 0.68rem; font-weight: 600; padding: 2px 7px; border-radius: 999px; cursor: pointer;
            transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
            display: inline-flex; align-items: center; gap: 3px;
        }
        .gcb-msg-act-btn:hover {
            background: rgba(0, 240, 255, 0.2); border-color: var(--gcb-primary); color: #ffffff;
            transform: translateY(-1px); box-shadow: 0 0 8px var(--gcb-primary-glow);
        }
        .gcb-msg-act-btn:active { transform: scale(0.94); }
        .gcb-msg-act-btn.del:hover {
            background: rgba(239, 68, 68, 0.25); border-color: #ef4444; color: #fca5a5;
            box-shadow: 0 0 8px rgba(239, 68, 68, 0.4);
        }

        /* Markdown Elements */
        .gcb-p { margin: 0 0 8px 0; line-height: 1.6; color: #e2e8f0; }
        .gcb-p:last-child { margin-bottom: 0; }
        .gcb-bubble strong { color: #7dd3fc; font-weight: 700; }
        .gcb-bubble em { color: #cbd5e1; }
        .gcb-bubble a { color: #38bdf8; text-decoration: underline; text-underline-offset: 2px; }
        .gcb-bubble a:hover { color: #bae6fd; }
        .gcb-h1, .gcb-h2, .gcb-h3, .gcb-h4, .gcb-h5, .gcb-h6 {
            font-weight: 800; margin: 12px 0 6px 0; letter-spacing: -0.01em; line-height: 1.3;
        }
        .gcb-h1:first-child, .gcb-h2:first-child, .gcb-h3:first-child, .gcb-h4:first-child { margin-top: 2px; }
        .gcb-h1 {
            font-size: 1.08rem; color: var(--gcb-primary);
            padding-bottom: 4px; border-bottom: 1.5px solid rgba(0, 240, 255, 0.32);
        }
        .gcb-h2 {
            font-size: 0.96rem; color: #38bdf8;
            padding: 3px 0 3px 8px; border-left: 3px solid var(--gcb-primary);
            background: rgba(56, 189, 248, 0.06); border-radius: 0 6px 6px 0;
        }
        .gcb-h3 {
            font-size: 0.9rem; color: #34d399;
            padding-bottom: 2px; border-bottom: 1px dashed rgba(52, 211, 153, 0.28);
        }
        .gcb-h4, .gcb-h5, .gcb-h6 {
            display: inline-block; font-size: 0.84rem; color: #fbbf24;
            padding: 2px 8px; border-radius: 6px;
            background: rgba(251, 191, 36, 0.1); border-left: 2.5px solid #fbbf24;
        }

        .gcb-list { margin: 6px 0 8px 18px; line-height: 1.55; }
        .gcb-list li { margin-bottom: 5px; color: #e2e8f0; }
        .gcb-list li::marker { color: var(--gcb-primary); font-weight: 700; }
        .gcb-task-list { list-style: none; margin-left: 0; }
        .gcb-task-item { display: flex; align-items: center; gap: 6px; }
        .gcb-task-chk { font-size: 0.85rem; color: #94a3b8; }
        .gcb-task-chk.done { color: #10b981; }

        .gcb-divider { border: 0; height: 1px; background: var(--gcb-border); margin: 12px 0; }

        .gcb-quote {
            border-left: 3px solid var(--gcb-primary); padding: 4px 10px; margin: 8px 0;
            background: rgba(0, 240, 255, 0.04); color: #cbd5e1; font-style: italic; border-radius: 0 6px 6px 0;
        }

        /* Callouts / Alerts */
        .gcb-callout {
            display: flex; gap: 8px; padding: 8px 12px; border-radius: 8px; margin: 8px 0;
            background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(255, 255, 255, 0.1);
            font-size: 0.82rem; line-height: 1.45;
        }
        .gcb-callout-icon { font-size: 1rem; flex-shrink: 0; }
        .gcb-callout-content { flex: 1; color: #e2e8f0; }
        .gcb-callout-note { border-left: 3px solid var(--gcb-primary); background: rgba(0, 240, 255, 0.05); }
        .gcb-callout-tip { border-left: 3px solid #10b981; background: rgba(16, 185, 129, 0.05); }
        .gcb-callout-warning { border-left: 3px solid #f59e0b; background: rgba(245, 158, 11, 0.05); }
        .gcb-callout-important, .gcb-callout-caution { border-left: 3px solid #ef4444; background: rgba(239, 68, 68, 0.05); }

        .gcb-inline-code {
            background: rgba(0, 240, 255, 0.1); border: 1px solid rgba(0, 240, 255, 0.2);
            color: var(--gcb-primary); padding: 1px 5px; border-radius: 4px; font-family: 'Consolas', monospace; font-size: 0.8em;
        }

        /* Digital Table Card */
        .gcb-table-card {
            margin: 10px 0; border-radius: 10px; border: 1px solid var(--gcb-border);
            background: rgba(7, 11, 20, 0.95); overflow: hidden; box-shadow: 0 4px 14px rgba(0,0,0,0.5);
        }
        .gcb-table-header {
            display: flex; align-items: center; justify-content: space-between; padding: 6px 10px;
            background: rgba(15, 23, 42, 0.95); border-bottom: 1px solid var(--gcb-border);
            font-size: 0.7rem; font-family: monospace; color: #94a3b8;
        }
        .gcb-table-title { display: flex; align-items: center; gap: 6px; }
        .gcb-table-badge { font-weight: 700; color: var(--gcb-primary); }
        .gcb-table-dim { font-size: 0.62rem; color: #64748b; }
        .gcb-table-actions { display: flex; gap: 4px; }
        .gcb-table-btn {
            background: rgba(0, 240, 255, 0.1); border: 1px solid var(--gcb-border);
            border-radius: 4px; color: var(--gcb-primary); padding: 2px 7px; font-size: 0.65rem;
            font-weight: 600; cursor: pointer; transition: all 0.2s;
        }
        .gcb-table-btn:hover { background: var(--gcb-primary); color: #040810; }
        .gcb-table-scroll { overflow-x: auto; max-width: 100%; }
        .gcb-table { width: 100%; border-collapse: collapse; font-size: 0.78rem; text-align: left; }
        .gcb-table th {
            background: rgba(12, 19, 36, 0.95); color: #f8fafc; font-weight: 700; padding: 8px 10px;
            border-bottom: 2px solid var(--gcb-border); white-space: nowrap; font-family: monospace;
        }
        .gcb-table td {
            padding: 7px 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.05); color: #cbd5e1;
        }
        .gcb-table tr:nth-child(even) td { background: rgba(255, 255, 255, 0.02); }
        .gcb-table tr:hover td { background: rgba(0, 240, 255, 0.06); color: #ffffff; }

        /* Digital Diagram & SVG Cards */
        .gcb-diagram-card, .gcb-svg-card {
            margin: 10px 0; border-radius: 10px; border: 1px solid var(--gcb-border);
            background: #050811; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.6);
        }
        .gcb-diagram-header, .gcb-svg-header {
            display: flex; align-items: center; justify-content: space-between; padding: 6px 10px;
            background: rgba(15, 23, 42, 0.95); border-bottom: 1px solid var(--gcb-border);
            font-size: 0.7rem; font-family: monospace; color: #94a3b8;
        }
        .gcb-diagram-title { display: flex; align-items: center; gap: 6px; }
        .gcb-diagram-badge, .gcb-svg-badge { font-weight: 700; color: var(--gcb-primary); }
        .gcb-diagram-tabs, .gcb-svg-actions { display: flex; gap: 4px; }
        .gcb-diagram-tab, .gcb-svg-btn {
            background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 4px; color: #94a3b8; padding: 2px 7px; font-size: 0.65rem;
            cursor: pointer; transition: all 0.2s;
        }
        .gcb-diagram-tab.active { background: rgba(0, 240, 255, 0.15); border-color: var(--gcb-primary); color: var(--gcb-primary); }
        .gcb-diagram-tab:hover, .gcb-svg-btn:hover { background: var(--gcb-primary); color: #050811; }
        .gcb-diagram-visual, .gcb-svg-canvas {
            padding: 12px; overflow-x: auto; display: flex; justify-content: center; background: radial-gradient(#0c1424 0%, #050811 100%);
        }
        .gcb-diagram-svg { max-width: 100%; height: auto; }
        .gcb-diagram-source { padding: 10px; font-family: monospace; font-size: 0.75rem; color: #94a3b8; }

        /* Image Generation Card */
        .gcb-image-card {
            margin: 10px 0; border-radius: 12px; border: 1px solid var(--gcb-border);
            background: #060914; overflow: hidden; box-shadow: 0 6px 20px rgba(0,0,0,0.7);
        }
        .gcb-image-header {
            display: flex; align-items: center; justify-content: space-between; padding: 7px 12px;
            background: rgba(15, 23, 42, 0.95); border-bottom: 1px solid var(--gcb-border);
            font-size: 0.72rem; font-family: monospace;
        }
        .gcb-image-badge { font-weight: 700; color: var(--gcb-primary); display: flex; align-items: center; gap: 5px; }
        .gcb-image-actions { display: flex; gap: 4px; }
        .gcb-img-btn {
            background: rgba(0, 240, 255, 0.1); border: 1px solid var(--gcb-border);
            border-radius: 4px; color: var(--gcb-primary); padding: 2px 7px; font-size: 0.65rem; cursor: pointer;
        }
        .gcb-img-btn:hover { background: var(--gcb-primary); color: #040810; }
        .gcb-image-preview {
            padding: 8px; display: flex; justify-content: center; align-items: center;
            background: #03060d; min-height: 180px;
        }
        .gcb-rendered-img {
            max-width: 100%; max-height: 320px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);
            box-shadow: 0 4px 16px rgba(0,0,0,0.8); cursor: pointer; transition: transform 0.2s;
        }
        .gcb-rendered-img:hover { transform: scale(1.02); }
        .gcb-rendered-svg { width: 100%; display: flex; justify-content: center; }
        .gcb-image-prompt {
            padding: 6px 12px; font-size: 0.72rem; color: #94a3b8; font-style: italic; background: rgba(15, 23, 42, 0.8);
            border-top: 1px solid rgba(255,255,255,0.06);
        }

        /* Code box */
        .gcb-code-box { margin: 8px 0; border-radius: 10px; border: 1px solid var(--gcb-border); background: #060913; overflow: hidden; }
        .gcb-code-header {
            display: flex; align-items: center; justify-content: space-between; padding: 5px 10px;
            background: rgba(15, 23, 42, 0.9); border-bottom: 1px solid rgba(255, 255, 255, 0.08); font-size: 0.68rem; color: #94a3b8; font-family: monospace;
        }
        .gcb-code-lang { font-weight: 700; color: var(--gcb-primary); }
        .gcb-code-copy {
            background: rgba(0, 240, 255, 0.1); border: 1px solid var(--gcb-border);
            border-radius: 4px; color: var(--gcb-primary); padding: 2px 7px; font-size: 0.65rem; font-weight: 600; cursor: pointer; transition: all 0.2s;
        }
        .gcb-code-copy:hover { background: var(--gcb-primary); color: #040810; }
        .gcb-code-box pre { padding: 10px 12px; overflow-x: auto; font-family: 'Consolas', 'Fira Code', monospace; font-size: calc(var(--gcb-font-size) * 0.9); color: #e2e8f0; line-height: 1.45; }

        /* Quick chips / welcome state */
        .gcb-quick-chips { background: rgba(15, 23, 42, 0.6); border: 1px dashed var(--gcb-border); border-radius: 14px; padding: 12px; margin-top: 6px; }
        .gcb-chip-title { font-size: 0.7rem; font-weight: 700; color: var(--gcb-primary); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 8px; }
        .gcb-chips-row { display: flex; flex-wrap: wrap; gap: 6px; }
        .gcb-chip {
            background: rgba(0, 240, 255, 0.08); border: 1px solid var(--gcb-border); border-radius: 20px;
            color: #cbd5e1; padding: 5px 10px; font-size: 0.72rem; font-weight: 500; cursor: pointer; transition: all 0.2s ease; text-align: left;
        }
        .gcb-chip:hover { background: rgba(0, 240, 255, 0.2); border-color: var(--gcb-primary); color: #ffffff; transform: translateY(-1px); }

        /* Typing & Digital Process Telemetry HUD */
        .gcb-typing-bubble {
            display: flex; align-items: center; gap: 10px; color: #e2e8f0; font-size: 0.76rem; font-family: monospace;
            background: linear-gradient(110deg, rgba(15, 23, 42, 0.94), rgba(14, 165, 233, 0.14), rgba(15, 23, 42, 0.94)) !important;
            background-size: 220% 100% !important;
            border-color: rgba(56, 189, 248, 0.45) !important;
            animation: gcbShimmerSweep 2.4s linear infinite;
        }
        .gcb-hud-ring { width: 22px; height: 22px; flex-shrink: 0; }
        .gcb-hud-arc-a { transform-origin: 12px 12px; animation: gcbHudSpin 1.15s linear infinite; }
        .gcb-hud-arc-b { transform-origin: 12px 12px; animation: gcbHudSpinRev 1.6s linear infinite; }
        .gcb-hud-badge {
            font-size: 0.62rem; font-weight: 800; letter-spacing: 0.06em; padding: 2px 6px; border-radius: 5px;
            background: rgba(0, 240, 255, 0.16); border: 1px solid rgba(0, 240, 255, 0.45); color: var(--gcb-primary);
            flex-shrink: 0;
        }
        .gcb-hud-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #cbd5e1; }
        .gcb-hud-timer { font-size: 0.66rem; color: #38bdf8; font-weight: 700; min-width: 34px; text-align: right; flex-shrink: 0; }
        .gcb-eq {
            display: inline-flex; align-items: flex-end; gap: 2px; height: 11px; flex-shrink: 0;
        }
        .gcb-eq span {
            width: 2px; height: 100%; border-radius: 99px; background: currentColor;
            animation: gcbEqBar 0.78s ease-in-out infinite;
        }
        .gcb-eq span:nth-child(2) { animation-delay: 0.14s; }
        .gcb-eq span:nth-child(3) { animation-delay: 0.28s; }
        .gcb-eq span:nth-child(4) { animation-delay: 0.42s; }
        .gcb-api-run-out.running {
            border-color: rgba(56, 189, 248, 0.55);
            background: linear-gradient(110deg, rgba(2, 6, 23, 0.92), rgba(56, 189, 248, 0.16), rgba(2, 6, 23, 0.92));
            background-size: 200% 100%;
            animation: gcbShimmerSweep 1.6s linear infinite;
        }
        .gcb-input-area input[type="text"].voice-live {
            border-color: #f87171;
            box-shadow: 0 0 14px rgba(248, 113, 113, 0.32), inset 0 2px 4px rgba(0,0,0,0.5);
        }
        .gcb-dots span { display: inline-block; animation: gcbBounce 1.4s infinite ease-in-out both; font-weight: bold; font-size: 1.1rem; color: var(--gcb-primary); }
        .gcb-dots span:nth-child(1) { animation-delay: -0.32s; }
        .gcb-dots span:nth-child(2) { animation-delay: -0.16s; }

        /* Templates Floating Dropdown */
        .gcb-templates-dropdown {
            position: absolute; bottom: calc(100% + 6px); left: 10px; width: 330px; max-width: calc(100% - 20px);
            background: rgba(9, 13, 24, 0.98); border: 1px solid var(--gcb-border);
            border-radius: 14px; box-shadow: 0 16px 45px rgba(0,0,0,0.92), 0 0 20px var(--gcb-primary-glow);
            backdrop-filter: blur(24px); display: none; flex-direction: column; z-index: 150;
            overflow: hidden; animation: gcbFadeUp 0.18s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .gcb-templates-dropdown.open { display: flex; }
        .gcb-tpl-dropdown-header {
            display: flex; align-items: center; justify-content: space-between; padding: 8px 12px;
            background: rgba(15, 23, 42, 0.95); border-bottom: 1px solid var(--gcb-border);
            font-size: 0.68rem; font-weight: 800; color: var(--gcb-primary); font-family: monospace;
            letter-spacing: 0.04em;
        }
        .gcb-tpl-dropdown-list {
            max-height: 260px; overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 4px;
        }
        .gcb-tpl-dropdown-list::-webkit-scrollbar { width: 4px; }
        .gcb-tpl-dropdown-list::-webkit-scrollbar-thumb { background: rgba(0, 240, 255, 0.25); border-radius: 4px; }
        .gcb-tpl-item {
            display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 8px;
            background: rgba(255, 255, 255, 0.02); border: 1px solid transparent; cursor: pointer;
            transition: all 0.15s ease; text-align: left;
        }
        .gcb-tpl-item:hover {
            background: rgba(0, 240, 255, 0.12); border-color: var(--gcb-border); transform: translateX(2px);
        }
        .gcb-tpl-item.active {
            background: rgba(0, 240, 255, 0.2); border-color: var(--gcb-primary);
        }
        .gcb-tpl-item-icon { font-size: 1.1rem; flex-shrink: 0; }
        .gcb-tpl-item-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
        .gcb-tpl-item-name { font-size: 0.78rem; font-weight: 700; color: #f8fafc; }
        .gcb-tpl-item-desc { font-size: 0.64rem; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        /* Active Template Pill */
        .gcb-active-tpl-bar {
            padding: 4px 14px; background: rgba(0, 240, 255, 0.1); border-top: 1px solid var(--gcb-border);
            display: none; align-items: center; justify-content: space-between; font-size: 0.68rem; color: var(--gcb-primary);
        }
        .gcb-active-tpl-bar.show { display: flex; }
        .gcb-tpl-close { background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 0.75rem; padding: 0 4px; }
        .gcb-tpl-close:hover { color: #f87171; }

        /* Quick Action Toolbar Row (Above Input Box) */
        .gcb-toolbar-row {
            padding: 6px 12px 2px 12px; background: rgba(5, 8, 16, 0.98);
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            display: flex; align-items: center; justify-content: space-between; gap: 6px;
            position: relative; flex-shrink: 0;
        }
        .gcb-toolbar-chips {
            display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: none;
            width: 100%;
        }
        .gcb-toolbar-chips::-webkit-scrollbar { display: none; }
        .gcb-toolbar-chip {
            background: rgba(15, 23, 42, 0.85); border: 1px solid var(--gcb-border);
            border-radius: 6px; color: #94a3b8; font-size: 0.68rem; font-weight: 700;
            padding: 4px 9px; cursor: pointer; white-space: nowrap; transition: all 0.2s ease;
            display: inline-flex; align-items: center; gap: 4px; font-family: inherit; flex-shrink: 0;
        }
        .gcb-toolbar-chip:hover {
            border-color: var(--gcb-primary); color: #f8fafc;
            background: rgba(0, 240, 255, 0.12); box-shadow: 0 0 10px var(--gcb-primary-glow);
        }
        .gcb-toolbar-chip.active {
            border-color: var(--gcb-primary); background: rgba(0, 240, 255, 0.18); color: var(--gcb-primary);
        }
        .gcb-quick-ops-dock {
            position: relative; display: flex; align-items: center; gap: 4px; padding: 6px 10px 4px 10px;
            background: linear-gradient(180deg, rgba(8, 13, 26, 0.94), rgba(5, 8, 16, 0.98));
            border-top: 1px solid rgba(56, 189, 248, 0.18); flex-shrink: 0;
        }
        .gcb-ops-nav {
            width: 24px; height: 24px; border-radius: 999px; flex-shrink: 0;
            background: rgba(15, 23, 42, 0.95); border: 1px solid rgba(148, 163, 184, 0.25);
            color: #cbd5e1; font-size: 0.85rem; line-height: 1; font-weight: 800;
            display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
            transition: transform 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
        }
        .gcb-ops-nav:hover:not(:disabled) { border-color: var(--gcb-primary); color: #fff; box-shadow: 0 0 8px var(--gcb-primary-glow); transform: scale(1.06); }
        .gcb-ops-nav:active:not(:disabled) { transform: scale(0.92); }
        .gcb-ops-nav:disabled { opacity: 0.28; cursor: default; }
        .gcb-quick-ops {
            flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px;
            overflow-x: auto; scroll-behavior: smooth; padding: 2px 4px 4px 4px;
            scrollbar-width: thin; scrollbar-color: rgba(56, 189, 248, 0.35) transparent;
            mask-image: linear-gradient(90deg, transparent 0, #000 10px, #000 calc(100% - 10px), transparent 100%);
            -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 10px, #000 calc(100% - 10px), transparent 100%);
        }
        .gcb-quick-ops::-webkit-scrollbar { height: 3px; }
        .gcb-quick-ops::-webkit-scrollbar-track { background: transparent; }
        .gcb-quick-ops::-webkit-scrollbar-thumb { background: rgba(56, 189, 248, 0.32); border-radius: 999px; }
        .gcb-toolbar-chips::-webkit-scrollbar { display: none; }
        .gcb-toolbar-chips { display: flex; gap: 5px; overflow-x: auto; scrollbar-width: none; flex-wrap: nowrap; }
        .gcb-op-pill {
            background: rgba(15, 23, 42, 0.88); border: 1px solid rgba(148, 163, 184, 0.24);
            color: #cbd5e1; border-radius: 999px; padding: 4px 10px; font-size: 0.69rem; font-weight: 600;
            cursor: pointer; white-space: nowrap; flex-shrink: 0;
            transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
        }
        .gcb-op-pill:hover {
            border-color: var(--gcb-primary); color: #fff;
            background: rgba(56, 189, 248, 0.16); box-shadow: 0 2px 10px rgba(0, 240, 255, 0.2);
            transform: translateY(-1px);
        }
        .gcb-op-pill:active { transform: scale(0.94); }
        .gcb-ops-all-btn {
            flex-shrink: 0; border-radius: 999px; padding: 4px 10px; font-size: 0.69rem; font-weight: 700;
            background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.42);
            color: var(--gcb-primary); cursor: pointer; white-space: nowrap;
            transition: all 0.18s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .gcb-ops-all-btn:hover, .gcb-ops-all-btn.open {
            background: var(--gcb-primary); color: #040810; box-shadow: 0 0 12px var(--gcb-primary-glow);
        }
        .gcb-ops-drawer {
            display: none; flex-direction: column; gap: 8px; padding: 10px 12px;
            max-height: min(44vh, 270px); overflow-y: auto; flex-shrink: 0;
            background: rgba(7, 11, 22, 0.98); border-top: 1px solid var(--gcb-border);
            box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.55);
            animation: gcbDrawerIn 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .gcb-ops-drawer.open { display: flex; }
        @keyframes gcbDrawerIn {
            from { opacity: 0; transform: translateY(8px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .gcb-ops-drawer-top {
            display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
        }
        .gcb-ops-search {
            flex: 1; min-width: 120px; background: rgba(15, 23, 42, 0.95);
            border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 999px;
            color: #f8fafc; padding: 4px 10px; font-size: 0.72rem; outline: none;
        }
        .gcb-ops-search:focus { border-color: var(--gcb-primary); box-shadow: 0 0 8px var(--gcb-primary-glow); }
        .gcb-ops-cat-row { display: flex; gap: 4px; flex-wrap: wrap; }
        .gcb-ops-cat {
            border-radius: 999px; padding: 2px 8px; font-size: 0.64rem; font-weight: 700; cursor: pointer;
            border: 1px solid rgba(148, 163, 184, 0.22); background: rgba(15, 23, 42, 0.75); color: #94a3b8;
            transition: all 0.15s ease;
        }
        .gcb-ops-cat.active, .gcb-ops-cat:hover {
            border-color: var(--gcb-primary); color: #fff; background: rgba(56, 189, 248, 0.18);
        }
        .gcb-ops-grid {
            display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 5px;
        }
        .gcb-ops-grid .gcb-op-pill {
            text-align: left; border-radius: 9px; padding: 6px 9px;
            overflow: hidden; text-overflow: ellipsis;
        }
        .gcb-bubble table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 0.74rem; }
        .gcb-bubble th, .gcb-bubble td { padding: 4px 7px; border: 1px solid rgba(148, 163, 184, 0.2); text-align: left; }
        .gcb-bubble th { background: rgba(56, 189, 248, 0.1); color: #e2e8f0; font-weight: 700; }
        .gcb-send-btn.sending { opacity: 0.65; pointer-events: none; filter: saturate(0.7); }

        /* Dedicated Full-Width Input Area (Below Toolbar) */
        .gcb-input-area {
            position: relative;
            padding: 5px 12px 8px 12px; background: rgba(5, 8, 16, 0.98);
            display: flex; gap: 8px; align-items: center; flex-shrink: 0; width: 100%; box-sizing: border-box;
        }
        .gcb-slash-menu {
            position: absolute; left: 12px; right: 12px; bottom: 100%; margin-bottom: 4px;
            max-height: 220px; overflow-y: auto; z-index: 999;
            background: #0f172a; border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 10px;
            box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.55); padding: 4px; display: none; flex-direction: column; gap: 2px;
        }
        .gcb-slash-menu.open { display: flex; }
        .gcb-slash-item {
            display: flex; align-items: center; justify-content: space-between; gap: 8px;
            padding: 6px 9px; border-radius: 6px; border: none; background: transparent;
            color: #e2e8f0; font-size: 0.76rem; cursor: pointer; text-align: left; width: 100%;
        }
        .gcb-slash-item:hover, .gcb-slash-item.active { background: rgba(56, 189, 248, 0.16); color: #fff; }
        .gcb-slash-cmd { font-family: monospace; color: var(--gcb-primary); font-weight: 700; }
        .gcb-slash-desc { font-size: 0.7rem; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .gcb-input-area input[type="text"] {
            flex: 1; min-width: 0; background: rgba(15, 23, 42, 0.92); border: 1px solid var(--gcb-border);
            border-radius: 50px; padding: 9px 15px; font-size: var(--gcb-font-size); color: #f8fafc; outline: none;
            transition: all 0.2s ease; box-shadow: inset 0 2px 4px rgba(0,0,0,0.5);
        }
        .gcb-input-area input[type="text"]:focus {
            border-color: var(--gcb-primary); box-shadow: 0 0 16px var(--gcb-primary-glow), inset 0 2px 4px rgba(0,0,0,0.5);
            background: rgba(15, 23, 42, 1);
        }
        
        .gcb-send-btn {
            background: linear-gradient(135deg, var(--gcb-primary), var(--gcb-secondary)); border: none;
            border-radius: 50%; width: 36px; height: 36px; padding: 0; color: #040810; font-weight: 900; font-size: 1rem; line-height: 1;
            cursor: pointer; transition: all 0.2s ease; box-shadow: 0 4px 14px var(--gcb-primary-glow);
            display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .gcb-send-btn:hover {
            transform: translateY(-1px) scale(1.04); box-shadow: 0 6px 18px var(--gcb-primary-glow); filter: brightness(1.1);
        }
        .gcb-send-btn:active { transform: scale(0.94); }

        .gcb-input-extras {
            display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 0 14px 6px 14px;
            background: rgba(5, 8, 16, 0.98); font-size: 0.62rem; color: #64748b; font-family: monospace;
        }
        .gcb-voice-pause {
            display: inline-flex; align-items: center; gap: 4px; color: #94a3b8; white-space: nowrap; flex-shrink: 0;
            background: rgba(15, 23, 42, 0.85); border: 1px solid var(--gcb-border); border-radius: 999px;
            padding: 4px 8px; font-size: 0.64rem; font-family: monospace;
        }
        .gcb-voice-pause input[type="range"] {
            width: 58px; accent-color: var(--gcb-primary); cursor: pointer; height: 4px; margin: 0;
            padding: 0; background: transparent; border: none; box-shadow: none;
        }
        .gcb-voice-pause-val {
            color: var(--gcb-primary); font-weight: 700; min-width: 26px; text-align: right;
        }

        /* Overlay Cards */
        .gcb-overlay {
            position: absolute; inset: 0; background: rgba(5, 8, 16, 0.95); backdrop-filter: blur(20px);
            display: none; align-items: center; justify-content: center; padding: 16px; z-index: 100;
            border-radius: 20px; overflow-y: auto; animation: gcbFadeUp 0.2s ease;
        }
        .gcb-overlay.open { display: flex; }
        .gcb-card {
            width: 100%; max-width: 420px; background: rgba(13, 20, 36, 0.98); border: 1px solid var(--gcb-border);
            border-radius: 18px; padding: 20px; display: flex; flex-direction: column; gap: 12px;
            box-shadow: 0 20px 50px rgba(0,0,0,0.85);
        }
        .gcb-card h4 {
            font-size: 1rem; font-weight: 800; color: #f8fafc; text-align: center;
            background: linear-gradient(135deg, #ffffff 40%, var(--gcb-primary));
            -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        }
        .gcb-card label { font-size: 0.68rem; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; display: block; }
        .gcb-card input, .gcb-card select, .gcb-card textarea {
            width: 100%; background: rgba(5, 8, 16, 0.95); border: 1px solid var(--gcb-border);
            border-radius: 8px; padding: 9px 12px; font-size: 0.82rem; color: #f8fafc; outline: none; transition: all 0.2s;
        }
        .gcb-card input:focus, .gcb-card select:focus, .gcb-card textarea:focus {
            border-color: var(--gcb-primary); box-shadow: 0 0 10px var(--gcb-primary-glow);
        }
        .gcb-card select option { background: #0f172a; color: #f8fafc; }
        .gcb-actions { display: flex; gap: 8px; margin-top: 4px; }
        .gcb-btn-p, .gcb-btn-s {
            flex: 1; padding: 10px 14px; border-radius: 8px; font-size: 0.8rem; font-weight: 700;
            cursor: pointer; border: none; transition: all 0.2s;
        }
        .gcb-btn-p {
            background: linear-gradient(135deg, var(--gcb-primary), var(--gcb-secondary)); color: #040810;
            box-shadow: 0 4px 14px var(--gcb-primary-glow);
        }
        .gcb-btn-p:hover { transform: translateY(-1px); filter: brightness(1.1); }
        .gcb-btn-s { background: rgba(255, 255, 255, 0.06); color: #cbd5e1; border: 1px solid rgba(255, 255, 255, 0.12); }
        .gcb-btn-s:hover { background: rgba(255, 255, 255, 0.12); color: white; }
        .gcb-err { color: #f87171; font-size: 0.72rem; text-align: center; min-height: 16px; font-weight: 500; }
        .gcb-info { font-size: 0.68rem; color: #64748b; line-height: 1.45; text-align: center; }

        /* Sessions Drawer */
        .gcb-session-actions { display: flex; gap: 8px; margin-bottom: 4px; }
        .gcb-sessions-list { max-height: 280px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 4px; }
        .gcb-session-item {
            background: rgba(15, 23, 42, 0.8); border: 1px solid var(--gcb-border); border-radius: 10px;
            padding: 9px 12px; display: flex; align-items: center; justify-content: space-between; cursor: pointer; transition: all 0.2s;
        }
        .gcb-session-item:hover { background: rgba(0, 240, 255, 0.15); border-color: var(--gcb-primary); }
        .gcb-session-item.active { border-color: var(--gcb-primary); background: rgba(0, 240, 255, 0.18); box-shadow: 0 0 10px var(--gcb-primary-glow); }
        .gcb-session-info { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
        .gcb-session-title { font-size: 0.8rem; font-weight: 600; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .gcb-session-meta { font-size: 0.65rem; color: #94a3b8; display: flex; gap: 8px; align-items: center; font-family: monospace; }
        .gcb-session-del { background: transparent; border: none; color: #94a3b8; font-size: 0.82rem; cursor: pointer; padding: 3px 5px; border-radius: 5px; }
        .gcb-session-del:hover { background: rgba(239, 68, 68, 0.2); color: #f87171; }

        /* Usage Stats Grid */
        .gcb-usage-stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 6px 0; }
        .gcb-stat-item {
            background: rgba(5, 8, 16, 0.85); border: 1px solid var(--gcb-border);
            border-radius: 10px; padding: 10px; text-align: center; display: flex; flex-direction: column; gap: 2px;
        }
        .gcb-stat-val { font-size: 1.15rem; font-weight: 800; color: var(--gcb-primary); font-family: monospace; }
        .gcb-stat-lbl { font-size: 0.62rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }

        .gcb-filter-bar { display: flex; gap: 4px; margin: 6px 0; background: rgba(5, 8, 16, 0.8); padding: 3px; border-radius: 8px; border: 1px solid var(--gcb-border); }
        .gcb-filter-btn {
            flex: 1; padding: 5px 3px; background: transparent; border: none; color: #94a3b8; font-size: 0.66rem;
            font-weight: 600; border-radius: 6px; cursor: pointer; transition: all 0.2s; text-align: center;
        }
        .gcb-filter-btn:hover { background: rgba(0, 240, 255, 0.1); color: #cbd5e1; }
        .gcb-filter-btn.active { background: var(--gcb-primary); color: #040810; font-weight: 700; }
        .gcb-group-header { font-size: 0.68rem; font-weight: 700; color: var(--gcb-primary); margin: 8px 0 3px 0; padding-bottom: 3px; border-bottom: 1px solid var(--gcb-border); text-transform: uppercase; letter-spacing: 0.04em; text-align: left; }

        /* Floating HUD Toast */
        .gcb-toast {
            position: absolute; top: 58px; left: 50%; transform: translateX(-50%) translateY(-20px);
            background: rgba(13, 20, 36, 0.98); border: 1px solid var(--gcb-primary);
            color: #f8fafc; font-size: 0.74rem; font-weight: 600; padding: 6px 14px; border-radius: 30px;
            box-shadow: 0 8px 24px rgba(0,0,0,0.8), 0 0 14px var(--gcb-primary-glow);
            opacity: 0; pointer-events: none; transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1); z-index: 200;
        }
        .gcb-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

        /* Image Lightbox Modal */
        .gcb-lightbox {
            position: absolute; inset: 0; background: rgba(0, 0, 0, 0.92); z-index: 300;
            display: none; align-items: center; justify-content: center; padding: 20px;
        }
        .gcb-lightbox.open { display: flex; }
        .gcb-lightbox img { max-width: 95%; max-height: 90%; border-radius: 12px; border: 2px solid var(--gcb-primary); box-shadow: 0 0 30px var(--gcb-primary-glow); }
        .gcb-lightbox-close {
            position: absolute; top: 16px; right: 16px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2);
            color: white; width: 32px; height: 32px; border-radius: 50%; font-size: 1rem; cursor: pointer; display: flex; align-items: center; justify-content: center;
        }

        /* Grounding Source Chips & RAG Badges */
        .gcb-sources-panel {
            margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--gcb-border);
            display: flex; flex-direction: column; gap: 4px;
        }
        .gcb-sources-label {
            font-size: 0.65rem; font-weight: 700; color: var(--gcb-accent); font-family: monospace;
            text-transform: uppercase; letter-spacing: 0.04em; display: flex; align-items: center; gap: 4px;
        }
        .gcb-sources-list { display: flex; flex-wrap: wrap; gap: 6px; }
        .gcb-source-chip {
            background: rgba(0, 240, 255, 0.08); border: 1px solid var(--gcb-border);
            border-radius: 14px; padding: 3px 9px; font-size: 0.68rem; color: #38bdf8;
            text-decoration: none; display: inline-flex; align-items: center; gap: 4px;
            font-family: monospace; transition: all 0.2s ease;
        }
        .gcb-source-chip:hover {
            background: rgba(0, 240, 255, 0.22); border-color: var(--gcb-primary);
            color: #ffffff; transform: translateY(-1px); box-shadow: 0 0 8px var(--gcb-primary-glow);
        }

        .gcb-rag-badge {
            display: inline-flex; align-items: center; gap: 5px; font-size: 0.65rem;
            background: rgba(99, 102, 241, 0.15); border: 1px solid rgba(99, 102, 241, 0.35);
            color: #a5b4fc; border-radius: 12px; padding: 2px 8px; margin-bottom: 5px;
            font-family: monospace;
        }

        /* Document Vault Modal */
        .gcb-docs-list {
            max-height: 220px; overflow-y: auto; display: flex; flex-direction: column;
            gap: 6px; margin: 8px 0; padding-right: 4px;
        }
        .gcb-doc-item {
            display: flex; align-items: center; justify-content: space-between;
            padding: 8px 10px; background: rgba(15, 23, 42, 0.85); border: 1px solid var(--gcb-border);
            border-radius: 8px; transition: all 0.15s ease;
        }
        .gcb-doc-item:hover { background: rgba(0, 240, 255, 0.1); border-color: var(--gcb-primary); }
        .gcb-doc-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
        .gcb-doc-name { font-size: 0.78rem; font-weight: 700; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .gcb-doc-sub { font-size: 0.63rem; color: #94a3b8; font-family: monospace; }
        .gcb-doc-del { background: transparent; border: none; color: #94a3b8; cursor: pointer; padding: 3px 6px; border-radius: 4px; font-size: 0.8rem; }
        .gcb-doc-del:hover { background: rgba(239, 68, 68, 0.2); color: #f87171; }

        /* Operator Tab Switcher Bar */
        .gcb-tab-bar {
            display: none; gap: 6px; padding: 6px 12px; overflow-x: auto; align-items: center;
            background: rgba(15, 23, 42, 0.85); border-bottom: 1px solid var(--gcb-border);
            scrollbar-width: thin; flex-shrink: 0;
        }
        .gcb-tab-bar.visible { display: flex; }
        .gcb-tab-pill {
            display: inline-flex; align-items: center; gap: 2px; border-radius: 999px;
            background: rgba(30, 41, 59, 0.85); border: 1px solid rgba(148, 163, 184, 0.25);
            padding: 2px 4px 2px 8px; flex-shrink: 0; transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .gcb-tab-pill.active { border-color: var(--gcb-primary); background: rgba(0, 240, 255, 0.14); }
        .gcb-tab-switch {
            background: none; border: none; color: #e2e8f0; cursor: pointer; display: inline-flex;
            align-items: center; gap: 5px; font-size: 0.7rem; padding: 2px 4px;
        }
        .gcb-tab-dot { width: 6px; height: 6px; border-radius: 50%; background: #64748b; }
        .gcb-tab-dot.live { background: #22c55e; box-shadow: 0 0 6px #22c55e; }
        .gcb-tab-x {
            background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 0.8rem;
            line-height: 1; padding: 2px 5px; border-radius: 50%;
        }
        .gcb-tab-x:hover { color: #f87171; background: rgba(239, 68, 68, 0.2); }
        .gcb-tab-empty { font-size: 0.7rem; color: #94a3b8; }

        /* Operator Interactive Element Cards & Medium Image Grid */
        .gcb-op-card-list { display: flex; flex-direction: column; gap: 8px; width: 100%; }
        .gcb-op-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .gcb-op-el-card {
            background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(148, 163, 184, 0.22);
            border-radius: 10px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px;
        }
        .gcb-op-el-top { display: flex; align-items: center; gap: 6px; }
        .gcb-op-tag { font-family: monospace; font-size: 0.68rem; color: var(--gcb-primary); font-weight: 700; }
        .gcb-op-lbl { flex: 1; font-size: 0.75rem; font-weight: 600; color: #f1f5f9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .gcb-op-sel { font-size: 0.64rem; color: #94a3b8; word-break: break-all; }
        .gcb-op-el-ctrl { display: flex; gap: 6px; align-items: center; }
        .gcb-op-select, .gcb-op-input {
            flex: 1; min-width: 0; background: rgba(2, 6, 23, 0.7); color: #f8fafc;
            border: 1px solid rgba(148, 163, 184, 0.3); border-radius: 6px; padding: 4px 8px; font-size: 0.72rem;
        }
        .gcb-op-img-grid {
            display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 8px; margin-top: 4px;
        }
        .gcb-op-img-tile {
            background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(148, 163, 184, 0.22);
            border-radius: 8px; padding: 6px; display: flex; flex-direction: column; gap: 4px; align-items: center;
        }
        .gcb-op-img-thumb { width: 72px; height: 72px; object-fit: contain; border-radius: 6px; background: rgba(2, 6, 23, 0.6); }
        .gcb-op-img-meta { font-size: 0.62rem; color: #94a3b8; font-family: monospace; }
        .gcb-op-img-acts { display: flex; gap: 4px; }
        .gcb-lightbox-inner { display: flex; flex-direction: column; gap: 10px; align-items: center; max-width: 92%; max-height: 92%; }
        .gcb-lightbox-bar { display: flex; align-items: center; gap: 12px; color: #f8fafc; font-size: 0.8rem; }
        .gcb-api-st { font-size: 0.66rem; font-weight: 700; padding: 1px 6px; border-radius: 999px; font-family: monospace; }
        .gcb-api-st.ok { background: rgba(16, 185, 129, 0.16); color: #34d399; }
        .gcb-api-st.err { background: rgba(239, 68, 68, 0.18); color: #f87171; }
        .gcb-api-run-out {
            margin: 4px 0 0; padding: 6px 8px; border-radius: 6px; background: rgba(2, 6, 23, 0.8);
            border: 1px solid rgba(148, 163, 184, 0.2); color: #e2e8f0; font-family: monospace;
            font-size: calc(var(--gcb-font-size) * 0.84); max-height: 180px; overflow: auto; white-space: pre-wrap; word-break: break-word;
        }
        .gcb-api-run-out.hidden { display: none; }
        .gcb-api-details { font-size: 0.68rem; color: #94a3b8; }
        .gcb-api-details summary { cursor: pointer; user-select: none; }

        /* Removable Context Chips */
        .gcb-context-chips {
            display: flex; flex-wrap: wrap; gap: 5px; padding: 5px 12px;
            background: rgba(15, 23, 42, 0.55); border-top: 1px solid rgba(148, 163, 184, 0.14);
        }
        .gcb-ctx-chip {
            display: inline-flex; align-items: center; gap: 3px; border-radius: 999px;
            padding: 2px 7px; font-size: 0.66rem; border: 1px solid rgba(56, 189, 248, 0.35);
            background: rgba(56, 189, 248, 0.12); color: #bae6fd;
        }
        .gcb-ctx-chip.muted {
            opacity: 0.5; border-style: dashed; border-color: rgba(148, 163, 184, 0.3);
            background: transparent; color: #94a3b8;
        }
        .gcb-ctx-lbl, .gcb-ctx-x {
            background: none; border: none; color: inherit; cursor: pointer; font-size: inherit; padding: 0 2px;
        }
        .gcb-ctx-x:hover { color: #f87171; }
        .gcb-mic-btn {
            flex-shrink: 0; border-radius: 10px; padding: 8px 10px;
            background: rgba(15, 23, 42, 0.78); border: 1px solid var(--gcb-border);
            color: #cbd5e1; cursor: pointer; font-size: 0.95rem; line-height: 1;
            display: inline-flex; align-items: center; justify-content: center;
            transition: all 0.2s ease;
        }
        .gcb-mic-btn:hover {
            border-color: var(--gcb-primary); color: #ffffff;
            box-shadow: 0 0 8px var(--gcb-primary-glow);
        }
        .gcb-mic-btn.listening {
            background: rgba(239, 68, 68, 0.24); border-color: #f87171; color: #fecaca;
            animation: gcbMicPulse 1.15s ease-in-out infinite;
        }
        @keyframes gcbMicPulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(248, 113, 113, 0.55); }
            50% { box-shadow: 0 0 0 6px rgba(248, 113, 113, 0); }
        }
        @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
        }
    `,me.appendChild(bt);let Xt=document.createElement("div");Xt.innerHTML=`
        <button class="gcb-toggle" id="gcbToggle" title="Open STARAGENT">
            <span class="gcb-badge" id="gcbBadge">0</span>
        </button>
        <div class="gcb-panel" id="gcbPanel" data-theme="cyber-cyan" data-mode="chat">
            <div class="gcb-resize-handle gcb-resize-w" id="gcbResizeW" title="Drag to resize width"></div>
            <div class="gcb-resize-handle gcb-resize-h" id="gcbResizeH" title="Drag to resize height"></div>
            <div class="gcb-resize-handle gcb-resize-nw" id="gcbResizeNW" title="Drag to resize panel"></div>
            <!-- Digital HUD Toast -->
            <div class="gcb-toast" id="gcbToast"></div>

            <!-- Lightbox Zoom Modal -->
            <div class="gcb-lightbox" id="gcbLightbox">
                <button class="gcb-lightbox-close" id="gcbLightboxClose">\u2715</button>
                <img id="gcbLightboxImg" src="" alt="Full preview" />
            </div>

            <!-- Digital HUD Header -->
            <div class="gcb-header">
                <div class="gcb-header-left">
                    <button class="gcb-icon-btn" id="gcbSessionsBtn" title="Chat Sessions & Memory">\u{1F4AC}</button>
                    <div class="gcb-status-wrap" title="System Status: Online">
                        <div class="gcb-status-dot"></div>
                        <div class="gcb-status-ping"></div>
                    </div>
                    <div class="gcb-title-area">
                        <h3 id="gcbTitle">STARAGENT</h3>
                    </div>
                </div>
                <div class="gcb-header-actions">
                    <!-- Minimal Theme Toggle -->
                    <div class="gcb-theme-pills">
                        <button class="gcb-theme-btn active" data-theme="cyber-cyan" title="Cyan Mode">\u26A1</button>
                        <button class="gcb-theme-btn" data-theme="matrix-green" title="Matrix Mode">\u{1F7E2}</button>
                        <button class="gcb-theme-btn" data-theme="neon-violet" title="Violet Mode">\u{1F7E3}</button>
                    </div>
                    <div class="gcb-auto-wrap" id="gcbAutoWrap">
                        <button class="gcb-auto-btn" id="gcbAutoBtn" title="Automation Menu (Record, Replay, Save, Pick, Extract)">\u{1F3AF} Auto \u25BE</button>
                        <div class="gcb-auto-menu" id="gcbAutoMenu"></div>
                    </div>
                    <button class="gcb-icon-btn" id="gcbExportBtn" title="Export Chat to Markdown">\u{1F4BE}</button>
                    <button class="gcb-icon-btn" id="gcbClearBtn" title="Clear Active Chat">\u{1F5D1}\uFE0F</button>
                    <button class="gcb-icon-btn" id="gcbSettingsBtn" title="AI Provider & API Keys">\u2699\uFE0F</button>
                    <button class="gcb-icon-btn" id="gcbSideDockBtn" title="Toggle Side Panel" aria-label="Toggle Side Panel">\u25EB</button>
                    <button class="gcb-icon-btn" id="gcbDockBtn" title="Dock to Browser Page" aria-label="Dock to Browser Page">\u{1F4CC}</button>
                    <button class="gcb-icon-btn" id="gcbPopoutBtn" title="Open Outside Browser Window" aria-label="Open Outside Browser Window">\u2197</button>
                    <button class="gcb-icon-btn" id="gcbMinimizeBtn" title="Minimize Panel" aria-label="Minimize Panel">_</button>
                    <button class="gcb-icon-btn" id="gcbCloseBtn" title="Close Panel" aria-label="Close Panel">\u2715</button>
                </div>
            </div>

            <!-- Usage Info Bar -->
            <div class="gcb-usage-bar">
                <div class="gcb-mode-switch" id="gcbModeSwitch" title="Switch between General AI Chat and Ultra-Light Automation Operator">
                    <button class="gcb-mode-btn active" data-gcb-mode="chat">\u{1F4AC} Chat</button>
                    <button class="gcb-mode-btn" data-gcb-mode="operator">\u{1F916} Operator</button>
                </div>
                <span class="gcb-model-badge" id="gcbModelBadge">gemini-3.8-flash</span>
                <select class="gcb-font-select" id="gcbFontSizeSelect" title="Adjust chat font size" aria-label="Adjust chat font size">
                    ${Object.entries(Yt).map(([t,e])=>`<option value="${t}">${e.label}</option>`).join("")}
                </select>
                <span class="gcb-ai-mode" id="gcbAiIndicator" title="Live indicator: Local (0 AI tokens) vs AI Active"><span class="gcb-ai-dot"></span>Local \xB7 0 tok</span>
                <button class="gcb-usage-pill" id="gcbBuildPill" type="button" title="Build ${Ra.builtAt} \u2014 Click to reload extension" style="cursor:pointer;border:1px solid rgba(148,163,184,0.28);background:rgba(15,23,42,0.55)">\u21BB ${Ra.builtShort}</button>
                <span class="gcb-usage-pill" id="gcbBarTok">\u{1F512} LOCAL</span>
            </div>

            <!-- Live Browser Tab Switcher (Operator Mode) -->
            <div class="gcb-tab-bar" id="gcbTabBar" aria-label="Controlled browser tabs"></div>

            <!-- Messages Stream (Maximized Vertical Space) -->
            <div class="gcb-messages" id="gcbMessages"></div>
            <div class="gcb-messages" id="gcbOperatorMessages" style="display:none"></div>

            <!-- Active Template Banner (Only when a template is selected) -->
            <div class="gcb-active-tpl-bar" id="gcbActiveTplBar">
                <span id="gcbActiveTplLabel">Active Template Mode</span>
                <button class="gcb-tpl-close" id="gcbActiveTplClose" title="Clear Template Mode">\u2715</button>
            </div>

            <!-- Expandable Categorized Quick-Actions Drawer (Operator Mode) -->
            <div class="gcb-ops-drawer" id="gcbOpsDrawer" aria-label="All Operator Tools">
                <div class="gcb-ops-drawer-top">
                    <input type="text" class="gcb-ops-search" id="gcbOpsSearch" placeholder="Search 27 tools (e.g. json, traffic, audit, table)\u2026" autocomplete="off" />
                    <button class="gcb-ops-all-btn" id="gcbOpsDrawerClose" type="button" title="Collapse tools drawer">\u2715 Hide</button>
                </div>
                <div class="gcb-ops-cat-row" id="gcbOpsCats">
                    <button class="gcb-ops-cat active" data-ops-cat="all" type="button">All</button>
                    <button class="gcb-ops-cat" data-ops-cat="nav" type="button">\u{1F310} Nav</button>
                    <button class="gcb-ops-cat" data-ops-cat="qa" type="button">\u{1F9EA} QA &amp; Audit</button>
                    <button class="gcb-ops-cat" data-ops-cat="api" type="button">\u{1F4E1} API &amp; JSON</button>
                    <button class="gcb-ops-cat" data-ops-cat="dom" type="button">\u{1F39B}\uFE0F DOM &amp; Forms</button>
                </div>
                <div class="gcb-ops-grid" id="gcbOpsGrid"></div>
            </div>

            <!-- Quick Browser Operator Dock (Scrollable Rail + \u2039 \u203A Arrows + Expandable Grid) -->
            <div class="gcb-quick-ops-dock" id="gcbQuickOpsDock">
                <button class="gcb-ops-nav" id="gcbOpsPrev" type="button" title="Scroll tools left" aria-label="Scroll tools left">\u2039</button>
                <div class="gcb-quick-ops" id="gcbQuickOps">
                    <button class="gcb-op-pill" data-cat="nav" data-op-run="refresh" title="Reload target tab">\u21BB Refresh</button>
                    <button class="gcb-op-pill" data-cat="qa" data-op-run="/qa" title="Run UI Flow + Assertions + Full Audit QA Pipeline">\u2705 Full QA</button>
                    <button class="gcb-op-pill" data-cat="qa" data-op-run="audit this page" title="Run Performance, A11y, SEO, Security &amp; Network audit">\u{1F9EA} Full Audit</button>
                    <button class="gcb-op-pill" data-cat="qa" data-op-run="crawl this app" title="Crawl same-origin routes for errors &amp; broken imgs">\u{1F577}\uFE0F Crawl App</button>
                    <button class="gcb-op-pill" data-cat="nav" data-op-run="test mobile" title="Resize target window to 390x844 mobile &amp; check overflow">\u{1F4F1} Mobile</button>
                    <button class="gcb-op-pill" data-cat="nav" data-op-run="simulate offline" title="Simulate offline network errors on target tab">\u2708\uFE0F Offline</button>
                    <button class="gcb-op-pill" data-cat="dom" data-op-run="/upload" title="Attach file to page upload dropzone via DataTransfer">\u{1F4CE} Upload</button>
                    <button class="gcb-op-pill" data-cat="nav" data-op-run="go back" title="Go back in tab">\u2B05 Back</button>
                    <button class="gcb-op-pill" data-cat="nav" data-op-run="go forward" title="Go forward in tab">\u27A1 Forward</button>
                    <button class="gcb-op-pill" data-cat="api" data-op-run="see traffic" title="Show captured APIs list">\u{1F4E1} Traffic</button>
                    <button class="gcb-op-pill" data-cat="dom" data-op-run="get all dropdowns" title="List page dropdowns">\u25BE Dropdowns</button>
                    <button class="gcb-op-pill" data-cat="dom" data-op-run="show all buttons" title="List clickable buttons">\u{1F446} Buttons</button>
                    <button class="gcb-op-pill" data-cat="dom" data-op-run="get all checkboxes" title="List checkboxes, radios &amp; switches">\u2611\uFE0F Checkboxes</button>
                    <button class="gcb-op-pill" data-cat="dom" data-op-run="get all textboxes" title="List textboxes &amp; search inputs">\u270F\uFE0F Textboxes</button>
                    <button class="gcb-op-pill" data-cat="dom" data-op-run="show all links" title="List page links">\u{1F517} Links</button>
                    <button class="gcb-op-pill" data-cat="api" data-op-run="get emails" title="Extract emails &amp; phone numbers">\u{1F4C7} Contacts</button>
                    <button class="gcb-op-pill" data-cat="dom" data-op-run="auto-fill form" title="Auto-fill empty form fields">\u26A1 Auto-Fill</button>
                    <button class="gcb-op-pill" data-cat="qa" data-op-run="show console errors" title="Show runtime &amp; HTTP errors">\u{1F6A8} Errors</button>
                    <button class="gcb-op-pill" data-cat="api" data-op-run="extract tables" title="Extract tables &amp; grids (CSV/JSON)">\u{1F4CA} Tables</button>
                    <button class="gcb-op-pill" data-cat="api" data-op-run="extract page json" title="Extract exposed JSON-LD, __NEXT_DATA__, meta &amp; forms">\u{1F9EC} Page JSON</button>
                    <button class="gcb-op-pill" data-cat="api" data-op-run="extract images" title="Extract images from page">\u{1F5BC}\uFE0F Images</button>
                    <button class="gcb-op-pill" data-cat="qa" data-op-run="find broken images" title="Find broken or empty images">\u{1FA79} Broken Imgs</button>
                    <button class="gcb-op-pill" data-cat="qa" data-op-run="take screenshot" title="Capture &amp; preview tab screenshot">\u{1F4F8} Screenshot</button>
                    <button class="gcb-op-pill" data-cat="api" data-op-run="show storage" title="Inspect localStorage, sessionStorage &amp; cookies">\u{1F5C4}\uFE0F Storage</button>
                    <button class="gcb-op-pill" data-cat="api" data-op-run="extract text" title="Extract visible text">\u{1F4C4} Text</button>
                    <button class="gcb-op-pill" data-cat="nav" data-op-run="/clear" title="Clear current chat">\u{1F9F9} Clear</button>
                    <button class="gcb-op-pill" data-cat="nav" data-op-fill="/" title="Open slash commands menu">\u2318 Commands</button>
                </div>
                <button class="gcb-ops-nav" id="gcbOpsNext" type="button" title="Scroll tools right" aria-label="Scroll tools right">\u203A</button>
                <button class="gcb-ops-all-btn" id="gcbOpsToggleDrawer" type="button" title="Expand all tools grid" aria-expanded="false">\u25A6 All \u25BE</button>
            </div>

            <!-- Removable Context Chips -->
            <div class="gcb-context-chips" id="gcbContextChips" aria-label="Attached AI context"></div>

            <!-- Action Toolbar Row (Above Input Box) -->
            <div class="gcb-toolbar-row" id="gcbToolbarRow">
                <!-- Templates Floating Dropdown (Anchored to Toolbar) -->
                <div class="gcb-templates-dropdown" id="gcbTemplatesDropdown">
                    <div class="gcb-tpl-dropdown-header">
                        <span>\u2728 SELECT TEMPLATE</span>
                        <button class="gcb-tpl-close" id="gcbTplDropdownClose" title="Close Dropdown">\u2715</button>
                    </div>
                    <div class="gcb-tpl-dropdown-list">
                        ${m.map(t=>`
                            <div class="gcb-tpl-item" data-tpl-id="${t.id}" title="${t.title}">
                                <span class="gcb-tpl-item-icon">${t.icon}</span>
                                <div class="gcb-tpl-item-text">
                                    <div class="gcb-tpl-item-name">${t.name}</div>
                                    <div class="gcb-tpl-item-desc">${t.title}</div>
                                </div>
                            </div>
                        `).join("")}
                    </div>
                </div>

                <div class="gcb-toolbar-chips">
                    <button class="gcb-toolbar-chip" id="gcbTemplatesToggleBtn" title="Choose Template">\u{1F4CB} Templates \u25BE</button>
                    <button class="gcb-toolbar-chip" id="gcbDocsBtn" title="Document Vault &amp; RAG Knowledge Store" style="color:var(--gcb-accent);">\u{1F4C1} Docs</button>
                    <button class="gcb-toolbar-chip" id="gcbWebToggle" title="Toggle Agentic Web Search &amp; Grounding (ON/OFF)">\u{1F310} Web: OFF</button>
                    <button class="gcb-toolbar-chip" id="gcbMemoryToggle" title="Toggle Past Session Context (Memory ON/OFF)">\u{1F9E0} ON</button>
                    <button class="gcb-toolbar-chip" id="gcbImgBtn" title="Generate AI Image / Visual Art">\u{1F3A8} Visual</button>
                </div>
            </div>

            <!-- Dedicated Full-Width Input Area (Below Toolbar) -->
            <div class="gcb-input-area">
                <div class="gcb-slash-menu" id="gcbSlashMenu"></div>
                <input type="text" id="gcbInput" placeholder="Ask STARAGENT, type / for commands, or use \u{1F399}\uFE0F voice..." autocomplete="off" />
                <button class="gcb-mic-btn" id="gcbMicBtn" type="button" title="Voice Input (Click to speak)" aria-label="Voice input">\u{1F399}\uFE0F</button>
                <label class="gcb-voice-pause" id="gcbVoicePauseWrap" title="Voice auto-fetch pause duration (0.1s \u2013 2.0s)">
                    <input type="range" id="gcbVoicePauseRange" min="0.1" max="2.0" step="0.1" value="0.7" aria-label="Voice pause duration seconds" />
                    <span class="gcb-voice-pause-val" id="gcbVoicePauseVal">0.7s</span>
                </label>
                <button class="gcb-send-btn" id="gcbSend" type="button" title="Send message" aria-label="Send message">\u27A4</button>
            </div>

            <!-- Real-time Token & Status -->
            <div class="gcb-input-extras">
                <span id="gcbInputTokenCount">0 chars \u2022 ~0 tokens</span>
                <span id="gcbInputModeHint">\u{1F310} Web Agent &amp; \u{1F4C1} RAG Ready</span>
            </div>

            <!-- Overlay Cards -->
            <div class="gcb-overlay" id="gcbOverlay">
                <!-- Document Vault & RAG Card -->
                <div class="gcb-card" id="gcbDocsForm" style="display:none; max-width:440px;">
                    <h4>\u{1F4C1} Document Vault &amp; RAG Store</h4>
                    <div class="gcb-info">Store specs, daily notes, or API docs. Slices into compact chunks (&lt; 250 tokens) for instant AI context.</div>
                    
                    <div style="display:flex; gap:6px; align-items:center; margin-top:4px;">
                        <input type="file" id="gcbDocFileInput" accept=".md,.txt,.json,.yaml,.yml,.csv,.js,.ts" style="display:none;" />
                        <button class="gcb-btn-p" id="gcbDocUploadBtn" style="padding:7px 12px; font-size:0.75rem;">\u2B06 Upload File (.md, .json, .txt)</button>
                        <button class="gcb-btn-s" id="gcbDocRagToggle" style="padding:7px 10px; font-size:0.75rem; white-space:nowrap;">Auto-RAG: ON</button>
                    </div>

                    <div style="margin-top:6px;">
                        <label>Quick Paste Daily Notes / Specs</label>
                        <textarea id="gcbDocPasteText" rows="2" placeholder="Paste daily notes, API endpoints, or specs here..."></textarea>
                        <button class="gcb-btn-s" id="gcbDocAddNoteBtn" style="width:100%; margin-top:4px; font-size:0.72rem;">\u2795 Add Note to Vault</button>
                    </div>

                    <label style="margin-top:6px;">Indexed Documents &amp; Chunks (<span id="gcbDocCount">0</span>)</label>
                    <div class="gcb-docs-list" id="gcbDocsList"></div>

                    <div class="gcb-actions">
                        <button class="gcb-btn-s" id="gcbClearDocsBtn" style="color:#f87171;">\u{1F5D1}\uFE0F Clear Vault</button>
                        <button class="gcb-btn-s" id="gcbDocsCancel">Close</button>
                    </div>
                </div>

                <!-- High Token Warning Card -->
                <div class="gcb-card" id="gcbTokenWarnForm" style="display:none;">
                    <h4 style="color:#f59e0b;">\u26A0\uFE0F High Token Warning</h4>
                    <div class="gcb-info" id="gcbTokenWarnText" style="margin-bottom:12px; font-size:0.82rem; color:#fde68a; line-height:1.5;"></div>
                    <div class="gcb-actions">
                        <button class="gcb-btn-s" id="gcbTokenWarnCancel">Cancel Prompt</button>
                        <button class="gcb-btn-p" id="gcbTokenWarnSend" style="background:linear-gradient(135deg, #ea580c, #c2410c);">Send Anyway \u{1F680}</button>
                    </div>
                </div>

                <!-- Security Lock Form -->
                <div class="gcb-card" id="gcbLockForm" style="display:none;">
                    <h4>\u{1F512} Security Settings Lock</h4>
                    <div class="gcb-info" style="margin-bottom:6px;">Type "TDM" and select Today's calendar date to unlock Settings.</div>
                    <div>
                        <label>Text Code (Must type "TDM")</label>
                        <input type="text" id="gcbLockText" placeholder="Type TDM here..." autocomplete="off" />
                    </div>
                    <div>
                        <label>Password Date (Select from Calendar)</label>
                        <input type="date" id="gcbLockDate" />
                    </div>
                    <div class="gcb-err" id="gcbLockError"></div>
                    <div class="gcb-actions">
                        <button class="gcb-btn-s" id="gcbLockCancel">Cancel</button>
                        <button class="gcb-btn-p" id="gcbLockSubmit">Unlock Settings \u{1F513}</button>
                    </div>
                </div>

                <!-- Sessions List Card -->
                <div class="gcb-card" id="gcbSessionsForm" style="display:none;">
                    <h4>\u{1F4AC} Chat Sessions &amp; Memory</h4>
                    <div class="gcb-session-actions">
                        <button class="gcb-btn-p" id="gcbNewSessionBtn">\u2795 New Chat</button>
                        <button class="gcb-btn-s" id="gcbShowUsageBtn">\u{1F4CA} Usage Stats</button>
                    </div>
                    <div class="gcb-filter-bar">
                        <button class="gcb-filter-btn gcb-mem-filter-btn active" data-mode="all">\u{1F4AC} Sessions</button>
                        <button class="gcb-filter-btn gcb-mem-filter-btn" data-mode="date">\u{1F4C5} Date-wise</button>
                        <button class="gcb-filter-btn gcb-mem-filter-btn" data-mode="week">\u{1F5D3}\uFE0F Week-wise</button>
                        <button class="gcb-filter-btn gcb-mem-filter-btn" data-mode="month">\u{1F4CA} Month-wise</button>
                    </div>
                    <div class="gcb-sessions-list" id="gcbSessionsList"></div>
                    <div class="gcb-actions">
                        <button class="gcb-btn-s" id="gcbClearAllSessionsBtn" style="color:#f87171;">\u{1F5D1}\uFE0F Clear All Sessions</button>
                        <button class="gcb-btn-s" id="gcbSessionsCancel">Close</button>
                    </div>
                </div>

                <!-- Usage Statistics Card -->
                <div class="gcb-card" id="gcbUsageForm" style="display:none;">
                    <h4 id="gcbUsageHeading">\u{1F4CA} Unified AI Usage Statistics</h4>
                    <div class="gcb-filter-bar">
                        <button class="gcb-filter-btn gcb-usage-range-btn active" data-range="today">Today</button>
                        <button class="gcb-filter-btn gcb-usage-range-btn" data-range="week">This Week</button>
                        <button class="gcb-filter-btn gcb-usage-range-btn" data-range="month">This Month</button>
                        <button class="gcb-filter-btn gcb-usage-range-btn" data-range="all">All-Time</button>
                    </div>
                    <div class="gcb-usage-stats-grid">
                        <div class="gcb-stat-item"><span class="gcb-stat-val" id="gcbStatTodayReq">0</span><span class="gcb-stat-lbl">Requests</span></div>
                        <div class="gcb-stat-item"><span class="gcb-stat-val" id="gcbStatTodayTok">0</span><span class="gcb-stat-lbl">Tokens Used</span></div>
                        <div class="gcb-stat-item"><span class="gcb-stat-val" id="gcbStatTotalReq">0</span><span class="gcb-stat-lbl">All-Time Req</span></div>
                        <div class="gcb-stat-item"><span class="gcb-stat-val" id="gcbStatTotalTok">0</span><span class="gcb-stat-lbl">All-Time Tok</span></div>
                    </div>
                    <div class="gcb-info" id="gcbUsageProviderInfo">Active Provider: Gemini</div>
                    <div class="gcb-actions">
                        <button class="gcb-btn-s" id="gcbUsageCancel">Close</button>
                    </div>
                </div>

                <!-- Settings -->
                <div class="gcb-card" id="gcbSettingsForm" style="display:none;">
                    <h4>\u2699\uFE0F Multi-AI Configuration</h4>
                    <div>
                        <label>AI Provider</label>
                        <select id="gcbProviderSelect">
                            <option value="gemini">Google Gemini AI</option>
                            <option value="groq">Groq AI (Ultra Fast)</option>
                            <option value="openai">OpenAI (ChatGPT)</option>
                            <option value="copilot">Microsoft Copilot / Azure AI</option>
                            <option value="ollama">Ollama / Localhost (Zero-Key)</option>
                            <option value="custom">Custom AI Endpoint (URL + Model + Key)</option>
                        </select>
                    </div>
                    <div id="gcbModelSelectWrap">
                        <label>Active Model</label>
                        <select id="gcbModelSelect"></select>
                    </div>
                    <div id="gcbCustomModelSection" style="display:none; margin-top:6px;">
                        <label>Custom Model Identifier</label>
                        <input type="text" id="gcbCustomModelInput" placeholder="e.g. qwen/qwen3.8-27b or meta-llama/..." />
                    </div>
                    <div id="gcbKeySectionGemini">
                        <label>Google Gemini API Key</label>
                        <div style="display:flex;gap:6px;align-items:center;">
                            <input type="password" id="gcbGeminiKey" placeholder="AIzaSy..." style="flex:1;" />
                            <button type="button" class="gcb-btn-s" data-clear-key="gemini" title="Delete saved Gemini key" style="padding:5px 8px;font-size:0.72rem;">\u{1F5D1}\uFE0F Clear</button>
                        </div>
                        <span class="gcb-key-status" id="gcbGeminiStatus"></span>
                    </div>
                    <div id="gcbKeySectionGroq" style="display:none;">
                        <label>Groq API Key</label>
                        <div style="display:flex;gap:6px;align-items:center;">
                            <input type="password" id="gcbGroqKey" placeholder="gsk_..." style="flex:1;" />
                            <button type="button" class="gcb-btn-s" data-clear-key="groq" title="Delete saved Groq key" style="padding:5px 8px;font-size:0.72rem;">\u{1F5D1}\uFE0F Clear</button>
                        </div>
                        <span class="gcb-key-status" id="gcbGroqStatus"></span>
                    </div>
                    <div id="gcbKeySectionOpenAI" style="display:none;">
                        <label>OpenAI API Key</label>
                        <div style="display:flex;gap:6px;align-items:center;">
                            <input type="password" id="gcbOpenAIKey" placeholder="sk-..." style="flex:1;" />
                            <button type="button" class="gcb-btn-s" data-clear-key="openai" title="Delete saved OpenAI key" style="padding:5px 8px;font-size:0.72rem;">\u{1F5D1}\uFE0F Clear</button>
                        </div>
                        <span class="gcb-key-status" id="gcbOpenAIStatus"></span>
                    </div>
                    <div id="gcbKeySectionCopilot" style="display:none;">
                        <label>Microsoft Copilot / Azure Endpoint URL</label>
                        <input type="text" id="gcbCopilotEndpoint" placeholder="https://models.inference.ai.azure.com/chat/completions" value="https://models.inference.ai.azure.com/chat/completions" />
                        <label style="margin-top:6px;">GitHub PAT / Azure OpenAI Key</label>
                        <div style="display:flex;gap:6px;align-items:center;">
                            <input type="password" id="gcbCopilotKey" placeholder="github_pat_... or Azure api-key" style="flex:1;" />
                            <button type="button" class="gcb-btn-s" data-clear-key="copilot" title="Delete saved Copilot key" style="padding:5px 8px;font-size:0.72rem;">\u{1F5D1}\uFE0F Clear</button>
                        </div>
                        <span class="gcb-key-status" id="gcbCopilotStatus"></span>
                        <div class="gcb-info" style="text-align:left;margin-top:3px;">Works with GitHub Copilot Models (<code>models.inference.ai.azure.com</code>) or Azure OpenAI deployment URLs (<code>*.openai.azure.com/openai/deployments/.../chat/completions?api-version=...</code>).</div>
                    </div>
                    <div id="gcbKeySectionOllama" style="display:none;">
                        <label>Ollama Endpoint (Localhost)</label>
                        <input type="text" id="gcbOllamaEndpoint" placeholder="http://localhost:11434" value="http://localhost:11434" />
                        <span class="gcb-key-status" id="gcbOllamaStatus" style="color:var(--gcb-accent);">\u2713 Localhost Zero-Key Mode</span>
                    </div>
                    <div id="gcbKeySectionCustom" style="display:none;">
                        <label>Profile Label (Optional)</label>
                        <input type="text" id="gcbCustomEndpointName" placeholder="e.g. OpenRouter DeepSeek, Local vLLM, Together AI..." />
                        <label style="margin-top:6px;">Custom AI Endpoint URL</label>
                        <input type="text" id="gcbCustomEndpointUrl" placeholder="https://api.example.com/v1/chat/completions" />
                        <label style="margin-top:6px;">Model Name / ID</label>
                        <input type="text" id="gcbCustomEndpointModel" placeholder="e.g. deepseek-chat, gpt-4o, llama-3.3-70b..." />
                        <label style="margin-top:6px;">API Key (optional for local servers)</label>
                        <div style="display:flex;gap:6px;align-items:center;">
                            <input type="password" id="gcbCustomEndpointKey" placeholder="sk-... or Bearer token" style="flex:1;" />
                            <button type="button" class="gcb-btn-s" data-clear-key="custom" title="Delete saved Custom Endpoint key" style="padding:5px 8px;font-size:0.72rem;">\u{1F5D1}\uFE0F Clear</button>
                        </div>
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;gap:6px;">
                            <span class="gcb-key-status" id="gcbCustomStatus"></span>
                            <button type="button" class="gcb-btn-s" id="gcbSaveCustomProfileBtn" style="padding:4px 10px;font-size:0.72rem;">\u{1F4BE} Save Endpoint Profile</button>
                        </div>
                        <div id="gcbCustomProfilesList" style="display:flex;flex-direction:column;gap:4px;margin-top:6px;"></div>
                    </div>
                    <div style="margin-top:8px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.08);">
                        <label style="color:var(--gcb-accent); font-weight:700;">\u{1F310} Optional Free Data API Keys</label>
                        <div class="gcb-info" style="margin-bottom:6px;">Optional keys for Alpha Vantage (Stocks), NewsAPI (News), &amp; FRED (St. Louis Fed).</div>
                        <div style="margin-top:4px;">
                            <label>Alpha Vantage Key (Stocks/Forex)</label>
                            <input type="password" id="gcbAlphaVantageKey" placeholder="Free key from alphavantage.co..." />
                        </div>
                        <div style="margin-top:4px;">
                            <label>NewsAPI Key (Global News)</label>
                            <input type="password" id="gcbNewsApiKey" placeholder="Free key from newsapi.org..." />
                        </div>
                        <div style="margin-top:4px;">
                            <label>FRED Key (Economic Data)</label>
                            <input type="password" id="gcbFredKey" placeholder="Free key from stlouisfed.org..." />
                        </div>
                    </div>
                    <div>
                        <label>System Prompt</label>
                        <textarea id="gcbSystemPrompt" rows="3"></textarea>
                    </div>
                    <div class="gcb-err" id="gcbSettingsError"></div>
                    <div id="gcbTestConnectResult" class="gcb-info" style="display:none;text-align:left;padding:6px 8px;border-radius:6px;background:rgba(15,23,42,0.7);border:1px solid rgba(255,255,255,0.12);"></div>
                    <div class="gcb-actions">
                        <button type="button" class="gcb-btn-s" id="gcbTestConnectBtn">\u{1F50C} Test Connect</button>
                        <button class="gcb-btn-s" id="gcbSettingsCancel">Cancel</button>
                        <button class="gcb-btn-p" id="gcbSettingsSave">Save Settings</button>
                    </div>
                    <div class="gcb-info">Keys are stored securely in Chrome Extension Storage and persist until manually deleted.</div>
                </div>
            </div>
        </div>
    `,me.appendChild(Xt);let g=t=>me.getElementById(t),At=g("gcbToggle"),R=g("gcbPanel"),le=g("gcbMessages"),ge=g("gcbOperatorMessages"),Ne=g("gcbTabBar"),ut=g("gcbContextChips"),st=ut?qs(ut):null,ue=!1,F=(t,e=0)=>new Promise(a=>{if(!chrome.runtime?.id)return a({ok:!1,error:"Extension context invalidated \u2014 refresh this page or reopen the extension."});try{chrome.runtime.sendMessage(t,i=>{let d=chrome.runtime.lastError?.message;if(i)return a(i);if(e<2){setTimeout(()=>F(t,e+1).then(a),e===0?150:350);return}a({ok:!1,error:d?`${d} (reload extension in chrome://extensions)`:"No response (reload extension in chrome://extensions)"})})}catch(i){a({ok:!1,error:String(i)})}}),Te=Ne?_s(F,()=>Z(),t=>{Ke=t},Ne):null;try{chrome.runtime.onMessage.addListener(t=>{t?.action==="tdmTabsUpdated"&&ue&&Te&&Te.refresh()})}catch{}function Se(){return ue&&ge?ge:le}function Xs(t){ue=!!t,!ue&&typeof po=="function"&&po(!1),R&&(R.dataset.mode=ue?"operator":"chat"),le&&(le.style.display=ue?"none":"flex"),Ne&&Ne.classList.toggle("visible",ue),ue&&Te&&Te.refresh(),ue&&typeof lo=="function"&&requestAnimationFrame(lo),ge&&(ge.style.display=ue?"flex":"none",ue&&!ge.children.length&&ao("assistant","\u{1F916} **Automation Operator Mode** *(Per-tab isolated \xB7 Memory OFF \xB7 0 tokens for local actions)*\n\nUse `open <url>`, `get all dropdowns`, `show all buttons`, `show all search boxes`, `show all images`, `close tab`, `switch to tab <name>`, or `see traffic`.","op_welcome")),g("gcbModeSwitch")?.querySelectorAll(".gcb-mode-btn").forEach(e=>{e.classList.toggle("active",e.dataset.gcbMode===(ue?"operator":"chat"))})}let je=(()=>{try{return new URLSearchParams(window.location.search).get("standalone")==="1"}catch{return!1}})(),Et=g("gcbSideDockBtn"),nt=g("gcbDockBtn"),Zs=g("gcbBuildPill"),fo=g("gcbFontSizeSelect");Zs?.addEventListener("click",async()=>{X("\u21BB Reloading extension bundle\u2026"),await F({action:"reloadExtension"}),T||setTimeout(()=>{try{location.reload()}catch{}},350)});let Xo=t=>{let e=Ns(t);R&&R.style.setProperty("--gcb-font-size",`${e}px`),fo&&Yt[t]&&(fo.value=t);try{localStorage.setItem("__tdm_agent_font",Yt[t]?t:"normal")}catch{}};try{Xo(localStorage.getItem("__tdm_agent_font")||"normal")}catch{Xo("normal")}fo?.addEventListener("change",()=>Xo(fo.value)),Et?.addEventListener("click",()=>{if(je)return;let t=R?.classList.toggle("docked");if(Et.classList.toggle("active",!!t),!T)try{localStorage.setItem("__tdm_agent_docked",t?"1":"0")}catch{}}),nt?.addEventListener("click",async()=>{if(je){await F({action:"openMainInspector",tabId:Z()}),window.close();return}if(T){let a=window.__tdmInjectedTabId||Z();await F({action:"undockChatbot",tabId:a}),await F({action:"openMainInspector",tabId:a}),window.__multiAiWidgetInjectedV3=!1,window.__tdmInjectedChatbot=!1,Me.remove();return}let t=Z(),e=await F({action:"injectChatbot",tabId:t});e?.ok?R?.classList.add("minimized"):X(`\u26A0\uFE0F Cannot dock to this page: ${e?.error||"Restricted URL"}`)}),(()=>{if(!R)return;try{let e=JSON.parse(localStorage.getItem("__tdm_agent_size")||"null");e?.w&&!je&&(R.style.width=`${e.w}px`),e?.h&&!je&&!R.classList.contains("docked")&&(R.style.height=`${e.h}px`)}catch{}let t=e=>a=>{if(R.classList.contains("minimized")||R.classList.contains("standalone"))return;a.preventDefault();let i=R.getBoundingClientRect(),d=a.clientX,h=a.clientY;R.classList.add("resizing");let p=b=>{if(e.includes("w")){let v=Math.round(Math.max(320,Math.min(window.innerWidth-20,i.width+(d-b.clientX))));R.style.width=`${v}px`}if(e.includes("h")&&!R.classList.contains("docked")){let v=Math.round(Math.max(340,Math.min(window.innerHeight-20,i.height+(h-b.clientY))));R.style.height=`${v}px`}},c=()=>{R.classList.remove("resizing"),window.removeEventListener("pointermove",p),window.removeEventListener("pointerup",c);try{let b=R.getBoundingClientRect();localStorage.setItem("__tdm_agent_size",JSON.stringify({w:Math.round(b.width),h:Math.round(b.height)}))}catch{}};window.addEventListener("pointermove",p),window.addEventListener("pointerup",c)};g("gcbResizeW")?.addEventListener("pointerdown",t("w")),g("gcbResizeH")?.addEventListener("pointerdown",t("h")),g("gcbResizeNW")?.addEventListener("pointerdown",t("wh"))})(),g("gcbModeSwitch")?.addEventListener("click",t=>{let e=t.target.closest("[data-gcb-mode]");e&&Xs(e.dataset.gcbMode==="operator")});let D=g("gcbInput"),ho=g("gcbSend"),Zo=g("gcbPopoutBtn"),xo=g("gcbMinimizeBtn"),yo=g("gcbCloseBtn"),Pa=g("gcbClearBtn"),Oa=g("gcbExportBtn"),za=g("gcbSettingsBtn"),Ye=g("gcbSlashMenu"),en=[{cmd:"/record",desc:"Start recording workflow on target tab"},{cmd:"/clear",desc:"Clear current chat messages"},{cmd:"/stop",desc:"Stop recording or playback"},{cmd:"/replay",desc:"Replay recorded flow (0 tokens)"},{cmd:"/save ",desc:"Save recorded flow with name"},{cmd:"/profile save ",desc:"Save login profile: <name> <user> <pass>"},{cmd:"/profiles",desc:"List saved login profiles"},{cmd:"open https://",desc:"Open URL & search / chain actions"},{cmd:"/qa",desc:"Run combined Flow + Assertions + Full Audit QA"},{cmd:"/upload",desc:"Attach file directly to page <input type='file'>"},{cmd:"crawl this app",desc:"Crawl same-origin routes for errors & load times"},{cmd:"test mobile",desc:"Switch target window to 390x844 mobile view"},{cmd:"test tablet",desc:"Switch target window to 768x1024 tablet view"},{cmd:"test desktop",desc:"Restore target window to 1366x860 desktop view"},{cmd:"simulate offline",desc:"Simulate offline network failure on target tab"},{cmd:"go online",desc:"Disable simulated offline/timeout network mode"},{cmd:"audit this page",desc:"Run Perf, A11y, SEO, Security & Network audit"},{cmd:"analyze https://",desc:"Open URL & run full extension audit"},{cmd:"check performance",desc:"Analyze load timings, FCP, long tasks & heap"},{cmd:"check a11y",desc:"Scan page for WCAG accessibility issues"},{cmd:"check seo",desc:"Inspect meta tags, canonical, headings & scripts"},{cmd:"login as ",desc:"Login with saved profile (0 tokens)"},{cmd:"fill  with ",desc:"Fill form field(s) & optionally submit"},{cmd:"wait for ",desc:"Wait for text + network idle"},{cmd:"verify  and no errors",desc:"Assert page text & check 4xx/5xx APIs"},{cmd:"extract tables",desc:"Extract tables & ARIA grids (CSV/JSON)"},{cmd:"extract images",desc:"Extract images with preview & download"},{cmd:"get all dropdowns",desc:"Interactive dropdowns from page"},{cmd:"show all buttons",desc:"Interactive clickable buttons"},{cmd:"get all checkboxes",desc:"Interactive checkboxes, radios & switches"},{cmd:"get all textboxes",desc:"Textboxes with Auto-Fill & Search"},{cmd:"show all links",desc:"Interactive page links"},{cmd:"get emails",desc:"Extract emails & phone numbers"},{cmd:"auto-fill form",desc:"Auto-fill empty visible form fields"},{cmd:"show console errors",desc:"Show runtime & HTTP errors with AI fix"},{cmd:"find broken images",desc:"Find broken or empty <img> elements"},{cmd:"take screenshot",desc:"Capture current tab screenshot with PNG download"},{cmd:"show storage",desc:"Inspect localStorage, sessionStorage & cookies"},{cmd:"scroll down",desc:"Scroll page (up/down/top/bottom/to text)"},{cmd:"see traffic",desc:"Show live captured APIs list (with filter, edit &amp; JSONPath)"},{cmd:"show failed apis",desc:"Filter captured APIs to 4xx/5xx/network errors"},{cmd:"rerun last api",desc:"Replay latest captured API in target tab &amp; inspect JSON"},{cmd:"query json $. from ",desc:"Slice JSONPath from captured API response"},{cmd:"extract page json",desc:"Extract exposed JSON-LD, __NEXT_DATA__, meta &amp; storage keys"},{cmd:"inspect element ",desc:"Inspect attributes, dataset, ARIA, computed styles &amp; XPath"},{cmd:"filter table where ",desc:"Filter extracted table rows by column condition"},{cmd:"refresh",desc:"Reload the target tab"}],Qe=0,Ge=[];function vo(){Ye&&Ye.classList.remove("open"),Ge=[]}function ea(t){!t||!D||(D.value=t.cmd,vo(),D.focus())}function wo(){if(!Ye||!D)return;let t=D.value;if(!t.startsWith("/")){vo();return}let e=t.slice(1).toLowerCase();if(Ge=en.filter(a=>a.cmd.toLowerCase().includes(e)||a.desc.toLowerCase().includes(e)),!Ge.length){vo();return}Qe=Math.min(Qe,Ge.length-1),Ye.innerHTML=Ge.map((a,i)=>`
            <button class="gcb-slash-item ${i===Qe?"active":""}" data-slash-i="${i}">
                <span class="gcb-slash-cmd">${K(a.cmd)}</span>
                <span class="gcb-slash-desc">${K(a.desc)}</span>
            </button>
        `).join(""),Ye.classList.add("open"),Ye.querySelectorAll("[data-slash-i]").forEach(a=>{a.onclick=i=>{i.preventDefault(),ea(Ge[Number(a.dataset.slashI)])}})}D&&Ye&&(D.addEventListener("input",()=>{Qe=0,wo()}),D.addEventListener("keydown",t=>{!Ye.classList.contains("open")||!Ge.length||(t.key==="ArrowDown"?(t.preventDefault(),Qe=(Qe+1)%Ge.length,wo()):t.key==="ArrowUp"?(t.preventDefault(),Qe=(Qe-1+Ge.length)%Ge.length,wo()):t.key==="Tab"?(t.preventDefault(),ea(Ge[Qe])):t.key==="Escape"?(t.preventDefault(),vo()):t.key==="Enter"&&D.value.startsWith("/")&&!/^\/(record|stop|replay|save|profile|profiles|image)\b/i.test(D.value)&&(t.preventDefault(),t.stopImmediatePropagation(),ea(Ge[Qe])))}));let Lt=g("gcbAutoBtn"),lt=g("gcbAutoMenu");function dt(){if(!Lt||!lt)return;let t=typeof window<"u"?window.TDMWS?.automation:null,e=t?t.getState():{recording:!1,playing:!1,stepsCount:0};Lt.classList.toggle("recording",!!e.recording),Lt.classList.toggle("playing",!!e.playing),Lt.innerHTML=e.recording?`<span class="gcb-rec-dot"></span> Rec (${e.stepsCount}) \u25BE`:e.playing?"\u25B6 Play\u2026 \u25BE":`\u{1F3AF} Auto${e.stepsCount?` (${e.stepsCount})`:""} \u25BE`,lt.innerHTML=`
            ${e.recording?`<button class="gcb-auto-item" data-gcb-au="stop">\u23F9 Stop Recording (${e.stepsCount})</button>`:'<button class="gcb-auto-item" data-gcb-au="record">\u23FA Start Recording</button>'}
            ${e.playing?'<button class="gcb-auto-item" data-gcb-au="stop-play">\u23F9 Stop Replay</button>':`<button class="gcb-auto-item" data-gcb-au="play" ${!e.stepsCount||e.recording?"disabled":""}>\u25B6 Replay Flow (${e.stepsCount})</button>`}
            <button class="gcb-auto-item" data-gcb-au="save" ${!e.stepsCount||e.recording?"disabled":""}>\u{1F4BE} Save Flow</button>
            <div class="gcb-auto-sep"></div>
            <button class="gcb-auto-item" data-gcb-au="pick">\u{1F3AF} Pick DOM Element</button>
            <button class="gcb-auto-item" data-gcb-au="extract">\u{1F4E4} Extract Page Data</button>
            <button class="gcb-auto-item" data-gcb-au="run-page">\u{1F310} Open URL &amp; Search\u2026</button>
            <button class="gcb-auto-item" data-gcb-au="ask" ${e.stepsCount?"":"disabled"}>\u2728 Ask AI about Flow</button>
        `,lt.querySelectorAll("[data-gcb-au]").forEach(a=>{a.addEventListener("click",async i=>{i.stopPropagation(),lt.classList.remove("open");let d=a.dataset.gcbAu,h=window.TDMWS?.automation;d==="record"?h&&(await h.startRecording(),dt()):d==="stop"?h&&(await h.stopRecording(),dt()):d==="play"?h&&(await h.replay(),dt()):d==="stop-play"?h&&(await h.stopPlayback(),dt()):d==="save"?h&&(await h.saveRecording(),dt()):d==="pick"?(window.TDMWS?.switchModule?.("automation"),setTimeout(()=>document.querySelector("#auPick")?.click(),250)):d==="extract"?(window.TDMWS?.switchModule?.("automation"),setTimeout(()=>document.querySelector('[data-tab="extract"]')?.click(),200)):d==="run-page"?D&&(D.value="open https://example.com and search for ",D.focus()):d==="ask"&&h?.sendFlowToAi()})})}Lt&&lt&&(dt(),Lt.addEventListener("click",t=>{t.stopPropagation(),dt(),lt.classList.toggle("open")}),me.addEventListener("click",()=>lt.classList.remove("open")),document.addEventListener("click",()=>lt.classList.remove("open")),window.TDM?.on?.("automationState",dt));let Na=g("gcbSessionsBtn"),tn=g("gcbModelBadge"),ta=g("gcbAiIndicator"),qa=me.querySelector(".gcb-usage-bar");function se(t,e,a=t==="ai"){if(ho&&ho.classList.toggle("sending",t==="ai"),qa&&qa.classList.toggle("proc-active",!!a),!ta)return;let i=t==="ai";ta.classList.toggle("ai-active",i||!!a);let d=(r.activeProvider||"gemini").toUpperCase(),h=e||(i?`AI Active (${d})`:"Local \xB7 0 tok");ta.innerHTML=a?`<span class="gcb-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></span>${K(h)}`:`<span class="gcb-ai-dot"></span>${K(h)}`}let mt=g("gcbOverlay"),ko=g("gcbToast"),Ba=g("gcbInputTokenCount"),Ua=g("gcbImgBtn"),it=g("gcbTemplatesDropdown"),Mt=g("gcbTemplatesToggleBtn"),_a=g("gcbTplDropdownClose"),Fa=g("gcbActiveTplBar"),on=g("gcbActiveTplLabel"),ja=g("gcbActiveTplClose"),Ga=g("gcbDocsBtn"),It=g("gcbWebToggle"),Co=g("gcbDocsForm"),So=g("gcbDocFileInput"),Ha=g("gcbDocUploadBtn"),Zt=g("gcbDocRagToggle"),oa=g("gcbDocPasteText"),Va=g("gcbDocAddNoteBtn"),$o=g("gcbDocsList"),Ja=g("gcbDocCount"),Ka=g("gcbClearDocsBtn"),Wa=g("gcbDocsCancel"),ft=g("gcbLightbox"),Ya=g("gcbLightboxImg"),Qa=g("gcbLightboxClose"),To=g("gcbSettingsForm"),Dt=g("gcbProviderSelect"),Rt=g("gcbModelSelect"),aa=g("gcbGeminiKey"),sa=g("gcbGroqKey"),na=g("gcbOpenAIKey"),an=g("gcbGeminiStatus"),sn=g("gcbGroqStatus"),nn=g("gcbOpenAIStatus"),Xa=g("gcbSystemPrompt"),Za=g("gcbSettingsSave"),es=g("gcbSettingsCancel"),Ao=g("gcbLockForm"),ia=g("gcbLockText"),ra=g("gcbLockDate"),Eo=g("gcbLockError"),ts=g("gcbLockSubmit"),os=g("gcbLockCancel"),ca=g("gcbSessionsForm"),eo=g("gcbSessionsList"),as=g("gcbNewSessionBtn"),ss=g("gcbShowUsageBtn"),ns=g("gcbClearAllSessionsBtn"),is=g("gcbSessionsCancel"),la=g("gcbUsageForm"),rs=g("gcbUsageCancel"),to=g("gcbMemoryToggle"),Lo=g("gcbTokenWarnForm"),cs=g("gcbTokenWarnText"),ls=g("gcbTokenWarnCancel"),ds=g("gcbTokenWarnSend"),ps=null;function X(t){ko&&(ko.textContent=t,ko.classList.add("show"),clearTimeout(ps),ps=setTimeout(()=>ko.classList.remove("show"),2400))}function gs(t){r.theme=t||"cyber-cyan",R.setAttribute("data-theme",r.theme),me.querySelectorAll(".gcb-theme-btn").forEach(e=>{e.classList.toggle("active",e.dataset.theme===r.theme)}),ae()}me.querySelectorAll(".gcb-theme-btn").forEach(t=>{t.addEventListener("click",()=>gs(t.dataset.theme))});let Mo="";function rn(t){if(typeof window>"u"||!window.speechSynthesis){X("\u26A0\uFE0F Speech synthesis unavailable in this context");return}let e=String(t||"").replace(/```[\s\S]*?```/g,"Code block omitted.").replace(/[#*_`]/g,"").trim();if(!e)return;if(window.speechSynthesis.speaking){let i=Mo===e;if(window.speechSynthesis.cancel(),i){Mo="",X("\u{1F507} Speech stopped");return}}Mo=e;let a=new SpeechSynthesisUtterance(e);a.rate=1.05,a.onend=()=>{Mo=""},window.speechSynthesis.paused&&window.speechSynthesis.resume(),window.speechSynthesis.speak(a),X("\u{1F50A} Reading message aloud...")}function cn(t,e){let a=Wt[t]||[],i=a.some(c=>c.id===e),d=a.map(c=>`<option value="${c.id}" ${c.id===e?"selected":""}>${c.name}</option>`).join("");d+=`<option value="custom" ${!i&&e?"selected":""}>\u270F\uFE0F Custom Model ID...</option>`,Rt.innerHTML=d;let h=g("gcbCustomModelSection"),p=g("gcbCustomModelInput");h&&(!i&&e?(h.style.display="block",p&&(p.value=e)):h.style.display=Rt.value==="custom"?"block":"none")}function oo(){let t=g("gcbCustomProfilesList");if(!t)return;let e=Array.isArray(r.customEndpoints)?r.customEndpoints:[];if(!e.length){t.innerHTML='<div class="gcb-info" style="text-align:left;">No saved custom endpoint profiles yet. Fill URL + Model + Key and click <b>Save Endpoint Profile</b>.</div>';return}t.innerHTML=e.map(a=>{let i=r.endpoints?.custom===a.url&&r.models?.custom===a.model;return`<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:6px;background:rgba(15,23,42,0.55);border:1px solid ${i?"var(--gcb-primary)":"rgba(255,255,255,0.1)"};font-size:0.74rem;">
                <div style="min-width:0;flex:1;overflow:hidden;">
                    <div style="font-weight:700;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${K(a.name||a.model||"Custom Endpoint")}</div>
                    <div style="color:#94a3b8;font-size:0.68rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${K(a.model||"")} \xB7 ${K(a.url||"")}</div>
                </div>
                <button type="button" class="gcb-btn-s" data-use-custom="${K(a.id)}" style="padding:3px 7px;font-size:0.68rem;">${i?"\u2713 Active":"Use"}</button>
                <button type="button" class="gcb-btn-s" data-del-custom="${K(a.id)}" title="Delete saved profile" style="padding:3px 7px;font-size:0.68rem;">\u{1F5D1}\uFE0F</button>
            </div>`}).join("")}function bs(){let t=Dt.value;g("gcbKeySectionGemini").style.display=t==="gemini"?"block":"none",g("gcbKeySectionGroq").style.display=t==="groq"?"block":"none",g("gcbKeySectionOpenAI").style.display=t==="openai"?"block":"none";let e=g("gcbKeySectionCopilot");e&&(e.style.display=t==="copilot"?"block":"none");let a=g("gcbKeySectionOllama");a&&(a.style.display=t==="ollama"?"block":"none");let i=g("gcbKeySectionCustom");i&&(i.style.display=t==="custom"?"block":"none");let d=g("gcbModelSelectWrap");d&&(d.style.display=t==="custom"?"none":"block");let h=g("gcbCustomModelSection");if(t==="custom"&&h&&(h.style.display="none"),t!=="custom"){let p=r.models[t]||Wt[t]?.[0]?.id;cn(t,p)}else oo()}Dt.addEventListener("change",bs),Rt.addEventListener("change",()=>{let t=g("gcbCustomModelSection");t&&(t.style.display=Rt.value==="custom"?"block":"none")});function us(){let t=new Date,e=new Intl.DateTimeFormat(void 0,{hour:"numeric",minute:"numeric",second:"numeric",hour12:!0}),a=new Intl.DateTimeFormat(void 0,{weekday:"long",year:"numeric",month:"long",day:"numeric"}),i=Intl.DateTimeFormat().resolvedOptions().timeZone||"Asia/Kolkata",d=a.format(t),h=e.format(t),p=t.getFullYear();return{iso:t.toISOString(),date:d,time:h,year:p,timezone:i,city:i.includes("/")?i.split("/")[1].replace(/_/g," "):"Local",latitude:12.9716,longitude:77.5946}}function ht(){To&&(To.style.display="none"),ca&&(ca.style.display="none"),la&&(la.style.display="none"),Ao&&(Ao.style.display="none"),Lo&&(Lo.style.display="none"),Co&&(Co.style.display="none")}function ln(){ht(),Pt(),da(),Co&&(Co.style.display="flex"),mt.classList.add("open")}function Pt(){if($o){if(Ja&&(Ja.textContent=$.length),$.length===0){$o.innerHTML='<div class="gcb-info" style="padding:12px;">No documents in Vault. Upload or paste notes above to index them.</div>';return}$o.innerHTML=$.map(t=>`
            <div class="gcb-doc-item">
                <div class="gcb-doc-meta">
                    <div class="gcb-doc-name" title="${K(t.name)}">\u{1F4C4} ${K(t.name)}</div>
                    <div class="gcb-doc-sub">${(t.chunks||[]).length} chunks \u2022 ${t.size?Math.round(t.size/1024*10)/10+" KB":"text"}</div>
                </div>
                <button class="gcb-doc-del" data-doc-id="${t.id}" title="Remove from Vault">\u{1F5D1}\uFE0F</button>
            </div>
        `).join(""),$o.querySelectorAll(".gcb-doc-del").forEach(t=>{t.addEventListener("click",()=>{dn(t.dataset.docId)})})}}async function dn(t){$=$.filter(e=>e.id!==t),await Y(),Pt(),X("\u{1F5D1}\uFE0F Document removed from Vault")}async function pn(){$=[],await Y(),Pt(),X("\u{1F5D1}\uFE0F Vault cleared")}function da(){let t=r.autoRag!==!1;Zt&&(Zt.textContent=t?"Auto-RAG: ON":"Auto-RAG: OFF",Zt.style.color=t?"var(--gcb-primary)":"#64748b")}function ms(){let t=!!r.webSearch;It&&(It.textContent=t?"\u{1F310} Web: ON":"\u{1F310} Web: OFF",It.style.color=t?"var(--gcb-primary)":"#64748b",It.style.boxShadow=t?"0 0 8px var(--gcb-primary-glow)":"none")}function Io(){ht(),ia&&(ia.value=""),ra&&(ra.value=Ue()),Eo&&(Eo.textContent=""),Ao&&(Ao.style.display="flex"),mt.classList.add("open")}function gn(){let t=(ia?.value||"").trim().toUpperCase(),e=ra?.value||"",a=Ue();t==="TDM"&&e===a?(ht(),bn(),ga("\u{1F513} Passcode Verified! Settings Unlocked.")):Eo&&(Eo.textContent="\u274C Access Denied! Must type 'TDM' and select Today's calendar date.")}function bn(){ht(),Dt.value=r.activeProvider||"gemini",aa.value=r.keys.gemini||"",sa.value=r.keys.groq||"",na.value=r.keys.openai||"";let t=g("gcbCopilotKey"),e=g("gcbCopilotEndpoint"),a=g("gcbCopilotStatus");t&&(t.value=r.keys.copilot||""),e&&(e.value=r.endpoints?.copilot||St);let i=g("gcbOllamaEndpoint");i&&(i.value=r.keys.ollama||"http://localhost:11434");let d=g("gcbCustomEndpointUrl"),h=g("gcbCustomEndpointModel"),p=g("gcbCustomEndpointKey"),c=g("gcbCustomStatus");d&&(d.value=r.endpoints?.custom||""),h&&(h.value=r.models?.custom||""),p&&(p.value=r.keys?.custom||""),c&&(c.textContent=r.endpoints?.custom?"\u2713 Custom Endpoint Saved Persistently":"No Custom Endpoint Set"),an.textContent=r.keys.gemini?"\u2713 Key Saved Persistently":"No Key Set",sn.textContent=r.keys.groq?"\u2713 Key Saved Persistently":"No Key Set",nn.textContent=r.keys.openai?"\u2713 Key Saved Persistently":"No Key Set",a&&(a.textContent=r.keys.copilot?"\u2713 Key/Token Saved Persistently":"No Key/Token Set"),oo(),Xa.value=r.systemPrompt,bs(),r.connectorKeys||(r.connectorKeys={alphaVantage:"",newsApi:"",fred:""});let b=g("gcbAlphaVantageKey"),v=g("gcbNewsApiKey"),B=g("gcbFredKey");b&&(b.value=r.connectorKeys.alphaVantage||""),v&&(v.value=r.connectorKeys.newsApi||""),B&&(B.value=r.connectorKeys.fred||"");let q=g("gcbTestConnectResult");q&&(q.style.display="none",q.textContent=""),To.style.display="flex",mt.classList.add("open")}function un(){ht(),Po(Q),ca.style.display="flex",mt.classList.add("open")}function mn(){ht(),hs(de),la.style.display="flex",mt.classList.add("open")}function Xe(){mt.classList.remove("open")}async function fn(){let t=Dt.value;r.activeProvider=t,r.keys.gemini=aa.value.trim(),r.keys.groq=sa.value.trim(),r.keys.openai=na.value.trim();let e=g("gcbCopilotKey"),a=g("gcbCopilotEndpoint");e&&(r.keys.copilot=e.value.trim()),r.endpoints||(r.endpoints={}),a&&(r.endpoints.copilot=a.value.trim()||St);let i=g("gcbOllamaEndpoint");i&&(r.keys.ollama=i.value.trim()||"http://localhost:11434");let d=g("gcbCustomEndpointUrl"),h=g("gcbCustomEndpointModel"),p=g("gcbCustomEndpointKey");d&&(r.endpoints.custom=d.value.trim()),p&&(r.keys.custom=p.value.trim());let c=Rt.value;t==="custom"?c=(h?.value||"").trim()||r.models.custom||"gpt-4o-mini":c==="custom"&&(c=(g("gcbCustomModelInput")?.value||"").trim()),r.models[t]=c||Wt[t]?.[0]?.id||"gemini-3.8-flash",r.systemPrompt=Xa.value.trim()||P.systemPrompt,r.connectorKeys||(r.connectorKeys={});let b=g("gcbAlphaVantageKey"),v=g("gcbNewsApiKey"),B=g("gcbFredKey");b&&(r.connectorKeys.alphaVantage=b.value.trim()),v&&(r.connectorKeys.newsApi=v.value.trim()),B&&(r.connectorKeys.fred=B.value.trim()),await ae(),Do(),Xe(),ga("\u2705 Settings saved persistently")}function Do(){let t=r.activeProvider||"gemini",e=r.models[t]||"gemini-3.8-flash";tn.textContent=`${t.toUpperCase()}: ${e}`}function fs(){I.day!==Ue()&&(I.day=Ue(),I.requestsToday=0,I.tokensToday=0,I.minuteTimestamps=[],he())}function hs(t=de){de=t;let e=0,a=0,i=Ue(),d=Pe(Date.now()),h=ke(Date.now());if(t==="today")e=I.requestsToday||L[i]?.requests||0,a=I.tokensToday||L[i]?.tokens||0;else if(t==="week"){for(let[b,v]of Object.entries(L))Pe(new Date(b).getTime())===d&&(e+=v.requests||0,a+=v.tokens||0);e===0&&(e=I.requestsToday||0,a=I.tokensToday||0)}else if(t==="month"){for(let[b,v]of Object.entries(L))ke(new Date(b).getTime())===h&&(e+=v.requests||0,a+=v.tokens||0);e===0&&(e=I.requestsToday||0,a=I.tokensToday||0)}else if(e=I.allTimeRequests||0,a=I.allTimeTokens||0,e===0)for(let[,b]of Object.entries(L))e+=b.requests||0,a+=b.tokens||0;let p={today:"Today",week:"This Week",month:"This Month",all:"All-Time"},c=g("gcbUsageHeading");c&&(c.textContent=`\u{1F4CA} AI Usage Stats (${p[t]||"Unified"})`),g("gcbStatTodayReq").textContent=e,g("gcbStatTodayTok").textContent=a,g("gcbStatTotalReq").textContent=I.allTimeRequests||e,g("gcbStatTotalTok").textContent=I.allTimeTokens||a,g("gcbUsageProviderInfo").textContent=`Active Provider: ${(r.activeProvider||"gemini").toUpperCase()} (${r.models[r.activeProvider||"gemini"]||""})`,me.querySelectorAll(".gcb-usage-range-btn").forEach(b=>{b.classList.toggle("active",b.dataset.range===t)})}function Ot(t=1,e=150){fs();let a=Ue();I.requestsToday=(I.requestsToday||0)+t,I.tokensToday=(I.tokensToday||0)+e,I.allTimeRequests=(I.allTimeRequests||0)+t,I.allTimeTokens=(I.allTimeTokens||0)+e,he(),L[a]||(L[a]={requests:0,tokens:0}),L[a].requests=(L[a].requests||0)+t,L[a].tokens=(L[a].tokens||0)+e,y(_e.USAGE_LOGS,L)}function Ro(t=""){let e="sess_"+Date.now(),a=t?t.slice(0,30)+(t.length>30?"...":""):"New Conversation",i={id:e,title:a,createdAt:Date.now(),provider:r.activeProvider||"gemini",model:r.models[r.activeProvider||"gemini"]||"gemini-3.8-flash",messages:[]};return E.unshift(i),M=e,re(),y(_e.ACTIVE,M),i}function zt(){let t=E.find(e=>e.id===M);return!t&&E.length>0&&(t=E[0],M=t.id),t||(t=Ro()),t}function hn(t){M=t,y(_e.ACTIVE,M),xt(),Xe(),Do()}function xs(t){let e=t.id===M,a=new Date(t.createdAt||Date.now()).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),i=(t.messages||[]).filter(d=>d.role!=="system").length;return`
            <div class="gcb-session-item ${e?"active":""}" data-id="${t.id}">
                <div class="gcb-session-info">
                    <span class="gcb-session-title">${K(t.title||"Untitled Session")}</span>
                    <span class="gcb-session-meta">
                        <span>${a}</span> \xB7 
                        <span style="text-transform:uppercase;color:var(--gcb-primary);">${t.provider||"gemini"}</span> \xB7 
                        <span>${i} msgs</span>
                        ${e?'<strong style="color:#10b981;">\u2713 Active</strong>':""}
                    </span>
                </div>
                <button class="gcb-session-del" data-del="${t.id}" title="Delete session">\u{1F5D1}\uFE0F</button>
            </div>
        `}function Po(t=Q){if(Q=t,me.querySelectorAll(".gcb-mem-filter-btn").forEach(e=>{e.classList.toggle("active",e.dataset.mode===t)}),!E||E.length===0){eo.innerHTML=`<div class="gcb-info" style="padding:16px;">No saved chat sessions. Click '\u2795 New Chat' to start one!</div>`;return}if(t==="all")eo.innerHTML=E.map(e=>xs(e)).join("");else{let e={};E.forEach(i=>{let d=i.createdAt||Date.now(),h="",p="";t==="date"?(h=Ue(d),p="\u{1F4C5} "+xe(h)):t==="week"?(h=Pe(d),p="\u{1F5D3}\uFE0F "+h):t==="month"&&(h=ke(d),p="\u{1F4CA} "+Le(h)),e[h]||(e[h]={label:p,items:[]}),e[h].items.push(i)});let a="";for(let i of Object.keys(e)){let d=e[i];a+=`<div class="gcb-group-header">${d.label} (${d.items.length} sessions)</div>`,a+=d.items.map(h=>xs(h)).join("")}eo.innerHTML=a}eo.querySelectorAll(".gcb-session-item").forEach(e=>{e.addEventListener("click",a=>{a.target.classList.contains("gcb-session-del")||hn(e.dataset.id)})}),eo.querySelectorAll(".gcb-session-del").forEach(e=>{e.addEventListener("click",a=>{a.stopPropagation(),xn(e.dataset.del)})})}function xn(t){E=E.filter(e=>e.id!==t),re(),M===t&&(M=E.length>0?E[0].id:null,M||Ro(),xt()),Po(Q)}function yn(){E=[],re(),Ro(),xt(),Po(Q),ga("Cleared all chat sessions")}function vn(t){let e=ge?.querySelector(`[data-msg-id="${t}"]`);if(e){e.classList.add("gcb-msg-deleting"),setTimeout(()=>e.remove(),250),X("\u{1F5D1}\uFE0F Message deleted from Operator stream");return}let a=zt();if(!a||!a.messages)return;let i=a.messages.findIndex(d=>d.id===t);if(i!==-1){a.messages.splice(i,1),re(),pa();let d=le?.querySelector(`[data-msg-id="${t}"]`);d&&(d.classList.add("gcb-msg-deleting"),setTimeout(()=>{d.remove(),a.messages.filter(h=>h.role!=="system").length===0&&xt()},250)),X("\u{1F5D1}\uFE0F Message deleted from conversation & AI memory")}}function xt(){le.innerHTML="";let e=(zt()?.messages||[]).filter(a=>a.role!=="system");if(e.length>0)for(let a of e)ao(a.role,a.content,a.id,a.type,a.dataUrl,a.svgCode,a.grounding,a.ragBadge);else ao("assistant","Hello! STARAGENT is ready. Select a template or ask anything!","welcome"),wn();pa()}function pa(){let t=me.getElementById("gcbBadge");t&&(t.textContent=E.length,t.classList.toggle("show",E.length>0))}function ao(t,e,a,i="text",d=null,h=null,p=null,c=null){let b=a||"msg_"+Date.now()+"_"+Math.random().toString(36).substr(2,5),v=document.createElement("div");v.className="gcb-msg "+(t==="user"?"user":"bot"),v.setAttribute("data-msg-id",b);let B=document.createElement("div");B.className="gcb-avatar",B.textContent=t==="user"?"\u{1F464}":"\u26A1";let q=document.createElement("div");if(q.className="gcb-msg-content-wrap",c){let U=document.createElement("div");U.className="gcb-rag-badge",U.innerHTML=K(c),q.appendChild(U)}let z=document.createElement("div");if(z.className="gcb-bubble",i==="image"&&d&&uo(d))z.innerHTML=`
                <div class="gcb-image-card">
                    <div class="gcb-image-header">
                        <span class="gcb-image-badge">\u{1F3A8} AI VISUAL ASSET</span>
                        <div class="gcb-image-actions">
                            <button class="gcb-img-btn" data-act="download-img">\u{1F4BE} Download</button>
                            <button class="gcb-img-btn" data-act="zoom-img">\u{1F50D} Zoom</button>
                        </div>
                    </div>
                    <div class="gcb-image-preview">
                        <img src="${K(d)}" alt="Generated AI Visual" class="gcb-rendered-img" />
                    </div>
                    <div class="gcb-image-prompt">${K(e||"")}</div>
                </div>
            `;else if(i==="svg"&&h){let U=Bs(h);z.innerHTML=`
                <div class="gcb-image-card">
                    <div class="gcb-image-header">
                        <span class="gcb-image-badge">\u{1F3A8} DIGITAL VECTOR GRAPHIC</span>
                        <div class="gcb-image-actions">
                            <button class="gcb-img-btn" data-act="download-svg-raw">\u{1F4BE} Download SVG</button>
                        </div>
                    </div>
                    <div class="gcb-image-preview">
                        <div class="gcb-rendered-svg">${U||'<span class="gcb-info">Invalid or unsafe SVG blocked.</span>'}</div>
                    </div>
                    <div class="gcb-image-prompt">${K(e||"")}</div>
                </div>
            `}else z.innerHTML=at(e);if(p&&Array.isArray(p.sources)&&p.sources.length>0){let U=document.createElement("div");U.className="gcb-sources-panel",U.innerHTML=`
                <div class="gcb-sources-label">\u{1F310} Grounded Web Sources</div>
                <div class="gcb-sources-list">
                    ${p.sources.map(V=>`
                        <a href="${K(V.uri)}" target="_blank" rel="noopener noreferrer" class="gcb-source-chip" title="${K(V.snippet||V.title||"")}">
                            \u{1F517} ${K(V.title||"Source")}
                        </a>
                    `).join("")}
                </div>
            `,z.appendChild(U)}let S=document.createElement("div");S.className="gcb-msg-actions",b!=="welcome"&&(S.innerHTML=`
                <button class="gcb-msg-act-btn" data-act="copy-msg" title="Copy text">\u{1F4CB} Copy</button>
                <button class="gcb-msg-act-btn" data-act="speak-msg" title="Read aloud">\u{1F50A} Speak</button>
                <button class="gcb-msg-act-btn del" data-act="del-msg" title="Delete from chat & AI memory">\u{1F5D1}\uFE0F Delete</button>
            `),q.appendChild(z),q.appendChild(S),v.appendChild(B),v.appendChild(q);let k=Se();k.appendChild(v),k.scrollTop=k.scrollHeight}let Oo=!1;function x(t,e,a="text",i=null,d=null,h=null,p=null){if(t==="user"&&Oo)return null;let c="msg_"+Date.now()+"_"+Math.random().toString(36).substr(2,5);if(!ue){let b=zt();b.messages.length===0&&t==="user"&&(b.title=e.slice(0,30)+(e.length>30?"...":""),b.provider=r.activeProvider||"gemini",b.model=r.models[r.activeProvider||"gemini"]||"gemini-3.8-flash"),b.messages.push({id:c,role:t,content:e,type:a,dataUrl:i,svgCode:d,grounding:h,ragBadge:p,timestamp:Date.now()}),re(),pa()}return ao(t,e,c,a,i,d,h,p),c}let zo=null;function He(){zo&&(clearInterval(zo),zo=null),se("local","Local \xB7 0 tok",!1);let t=me.getElementById("gcbTyping");t&&t.remove()}function rt(t="PROC",e="Executing digital pipeline\u2026",a="local"){He(),se(a,`${t} \xB7 Running\u2026`,!0);let i=Date.now(),d=document.createElement("div");d.className="gcb-msg bot",d.id="gcbTyping",d.innerHTML=`
            <div class="gcb-avatar">\u26A1</div>
            <div class="gcb-bubble gcb-typing-bubble">
                <svg class="gcb-hud-ring" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9.5" fill="none" stroke="rgba(56,189,248,0.22)" stroke-width="1.6"/>
                    <circle class="gcb-hud-arc-a" cx="12" cy="12" r="9.5" fill="none" stroke="var(--gcb-primary)" stroke-width="2" stroke-linecap="round" stroke-dasharray="24 36"/>
                    <circle class="gcb-hud-arc-b" cx="12" cy="12" r="5.5" fill="none" stroke="var(--gcb-secondary)" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="14 22"/>
                    <circle cx="12" cy="12" r="1.8" fill="var(--gcb-primary)"/>
                </svg>
                <span class="gcb-hud-badge">${K(t)}</span>
                <span class="gcb-hud-label">${K(e)}</span>
                <span class="gcb-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
                <span class="gcb-hud-timer">0.0s</span>
            </div>`;let h=Se();h.appendChild(d),h.scrollTop=h.scrollHeight;let p=d.querySelector(".gcb-hud-timer");zo=setInterval(()=>{p&&(p.textContent=`${((Date.now()-i)/1e3).toFixed(1)}s`)},100)}function Nt(t="AI is synthesizing response"){rt("NEURAL",t,"ai")}function Je(){He()}function wn(){let t=me.getElementById("gcbQuickChips");t&&t.remove();let e=document.createElement("div");e.className="gcb-quick-chips",e.id="gcbQuickChips",e.innerHTML=`
            <div class="gcb-chip-title">\u26A1 Instant Autonomous Data Tools</div>
            <div class="gcb-chips-row">
                <button class="gcb-chip" data-prompt="GOLD PRICE TODAY">\u26A1 Gold Price Today</button>
                <button class="gcb-chip" data-prompt="What is the current weather in Bengaluru?">\u{1F326}\uFE0F Bengaluru Weather</button>
                <button class="gcb-chip" data-prompt="What are the current live prices of Bitcoin and Ethereum in USD and INR?">\u{1FA99} Crypto Spot Rates</button>
                <button class="gcb-chip" data-prompt="/cve">\u{1F6E1}\uFE0F Active CVEs</button>
                <button class="gcb-chip" data-prompt="/hn">\u{1F310} Tech Trends (HN)</button>
                <button class="gcb-chip" data-prompt="Perform an OWASP Security & Vulnerability Audit on recent network traffic">\u{1F50D} Security Audit</button>
            </div>
        `,le.appendChild(e),e.querySelectorAll(".gcb-chip").forEach(a=>{a.addEventListener("click",()=>{D.value=a.dataset.prompt,Ve()})})}function Ie(t){let e=document.createElement("div");e.className="gcb-msg bot",e.innerHTML=`<div class="gcb-avatar">\u26A0\uFE0F</div><div class="gcb-bubble" style="background:rgba(220,38,38,0.2);color:#f87171;border-color:rgba(248,113,113,0.4);">${K(t)}</div>`;let a=Se();a.appendChild(e),a.scrollTop=a.scrollHeight}function ga(t){X(t)}function kn(){if(!it)return;it.classList.contains("open")?No():(it.classList.add("open"),Mt&&(Mt.style.boxShadow="0 0 10px var(--gcb-primary-glow)"))}function No(){it&&it.classList.remove("open"),Mt&&(Mt.style.boxShadow="")}function ys(t){let e=m.find(i=>i.id===t);if(!e)return;me.querySelectorAll(".gcb-tpl-item").forEach(i=>{i.classList.toggle("active",i.dataset.tplId===t)});let a=D.value.trim();a?a.startsWith(e.prefix)||(D.value=e.prefix+a):D.value=e.prefix,on.textContent=`${e.icon} ${e.name} Mode Active`,Fa.classList.add("show"),No(),D.focus(),X(`\u2728 Applied ${e.name} template`)}function ba(){me.querySelectorAll(".gcb-tpl-item").forEach(t=>t.classList.remove("active")),Fa.classList.remove("show")}Mt&&Mt.addEventListener("click",t=>{t.stopPropagation(),kn()}),_a&&_a.addEventListener("click",t=>{t.stopPropagation(),No()}),it&&it.querySelectorAll(".gcb-tpl-item").forEach(t=>{t.addEventListener("click",e=>{e.stopPropagation(),ys(t.dataset.tplId)})}),me.addEventListener("click",t=>{it&&it.classList.contains("open")&&!t.target.closest("#gcbTemplatesDropdown")&&!t.target.closest("#gcbTemplatesToggleBtn")&&No()}),ja&&ja.addEventListener("click",ba);async function vs(t,e,a){if(!e||!e.trim())throw new Error(`API key for ${t.toUpperCase()} is missing in Settings.`);if(t==="gemini"){try{let v=`https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(e.trim())}`,q=await fetch(v,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({instances:[{prompt:a}],parameters:{sampleCount:1,aspectRatio:"1:1"}})});if(q.ok){let z=await q.json(),S=z.predictions?.[0]?.bytesBase64Encoded,k=z.predictions?.[0]?.mimeType||"image/png";if(S)return{type:"image",dataUrl:`data:${k};base64,${S}`,prompt:a,provider:"gemini"}}}catch{}return{type:"svg",svgCode:((await so("gemini",e,"gemini-3.8-flash",[{role:"system",content:'You are an elite digital SVG designer. Generate a stunning modern cyber digital vector SVG graphic for the user prompt. Return ONLY valid XML <svg>...</svg> code with width="100%" height="260" viewBox="0 0 500 350". Do not include markdown code fences or explanation text.'},{role:"user",content:`Generate modern digital vector SVG art for: ${a}`}])).reply||"").replace(/^```(xml|svg)?/i,"").replace(/```$/i,"").trim(),prompt:a,provider:"gemini"}}if(t==="openai"){let c=await fetch("https://api.openai.com/v1/images/generations",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${e.trim()}`},body:JSON.stringify({model:"dall-e-2",prompt:a,n:1,size:"256x256",response_format:"b64_json"})});if(!c.ok){let B=await c.json().catch(()=>({}));throw new Error(B.error?.message||`OpenAI DALL-E HTTP ${c.status}`)}let v=(await c.json()).data?.[0]?.b64_json;if(!v)throw new Error("No image data returned from OpenAI");return{type:"image",dataUrl:`data:image/png;base64,${v}`,prompt:a,provider:"openai"}}let i=t==="copilot"?"copilot":"groq";return{type:"svg",svgCode:((await so(i,e,i==="copilot"?"gpt-4o":"qwen/qwen3.8-27b",[{role:"system",content:'You are an elite digital SVG designer. Generate a clean, modern cyber digital vector SVG graphic for the user prompt. Return ONLY valid XML <svg>...</svg> with width="100%" height="260" viewBox="0 0 500 350". Do not include markdown fences or text.'},{role:"user",content:`Generate modern digital vector SVG art for: ${a}`}])).reply||"").replace(/^```(xml|svg)?/i,"").replace(/```$/i,"").trim(),prompt:a,provider:i}}async function Cn(t){if(J)return;let e=(t||"").trim();if(!e)return;let a=r.activeProvider||"gemini",i=r.keys[a]||"";if(!i){Ie(`\u{1F511} Please set API key for ${a.toUpperCase()} in Settings (\u2699\uFE0F).`),Io();return}J=!0,D.value="",ba(),x("user",`\u{1F3A8} Generate Visual: "${e}"`),Nt("Synthesizing digital visual asset...");try{let d=null;typeof chrome<"u"&&chrome.runtime&&chrome.runtime.sendMessage?d=await new Promise((h,p)=>{chrome.runtime.sendMessage({action:"aiGenerateImage",provider:a,apiKey:i,prompt:e},c=>{chrome.runtime.lastError||!c?.ok?vs(a,i,e).then(h).catch(p):h(c.result)})}):d=await vs(a,i,e),J=!1,Je(),x("assistant",`\u{1F3A8} Generated Visual Asset for: "${e}"`,d.type,d.dataUrl,d.svgCode),Ot(1,200),X("\u2728 Visual asset generated successfully!")}catch(d){J=!1,Je(),Ie("Image generation error: "+(d?.message||"Failed to generate visual asset"))}}async function so(t,e,a,i,d=!1){if(!e||!e.trim())throw new Error(`Please set API key for ${t.toUpperCase()} in Settings (\u2699\uFE0F).`);if(t==="gemini"){let k=[],U=null;for(let j of i||[])if(j)if(j.role==="system"){let be=typeof j.content=="string"?j.content:JSON.stringify(j.content);be.trim()&&(U={parts:[{text:be}]})}else{let be=j.role==="assistant"?"model":"user",pe=[];if(typeof j.content=="string"?j.content.trim()&&(pe=[{text:j.content}]):Array.isArray(j.content)&&(pe=j.content.map(Ee=>typeof Ee=="string"?{text:Ee}:{text:Ee.text||JSON.stringify(Ee)}).filter(Ee=>Ee.text)),!pe.length)continue;k.length>0&&k[k.length-1].role===be?k[k.length-1].parts.push(...pe):k.push({role:be,parts:pe})}if(k.length===0){let j="Hello";U?.parts?.[0]?.text&&(j=U.parts[0].text),k.push({role:"user",parts:[{text:j}]})}let oe=`https://generativelanguage.googleapis.com/v1beta/models/${a||"gemini-3.8-flash"}:generateContent?key=${encodeURIComponent(e.trim())}`,te={contents:k};U&&(te.systemInstruction=U),d&&(te.tools=[{googleSearch:{}}]);let ne=await fetch(oe,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(te)});if(!ne.ok&&te.tools&&(delete te.tools,ne=await fetch(oe,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(te)})),!ne.ok){let j=await ne.json().catch(()=>({}));throw new Error(j&&j.error&&j.error.message||`Gemini API HTTP ${ne.status}`)}let ve=(await ne.json()).candidates?.[0],H=Array.isArray(ve?.content?.parts)?ve.content.parts:[],G=H.filter(j=>j&&!j.thought&&typeof j.text=="string").map(j=>j.text).join("").trim()||H.map(j=>j?.text||"").join("").trim();if(!G)throw new Error("Empty response from Gemini API");let ie=null,W=ve?.groundingMetadata;if(W){let j=W.webSearchQueries||[],be=(W.groundingChunks||[]).map(pe=>({title:pe.web?.title||"Web Reference",uri:pe.web?.uri||""})).filter(pe=>pe.uri);(j.length>0||be.length>0)&&(ie={queries:j,sources:be})}return{reply:G,grounding:ie}}let h=a||(t==="groq"?"qwen/qwen3.8-27b":t==="copilot"?"gpt-4o":t==="openai"?"gpt-4o-mini":"gemini-3.8-flash"),p=t==="copilot"?Os(e,h,r.endpoints?.copilot||St):null,c=p?p.endpoint:t==="groq"?"https://api.groq.com/openai/v1/chat/completions":"https://api.openai.com/v1/chat/completions",b=(i||[]).filter(k=>k&&typeof k.content=="string"?k.content.trim().length>0:!!k?.content),v=await fetch(c,{method:"POST",headers:p?p.headers:{"Content-Type":"application/json",Authorization:`Bearer ${e.trim()}`},body:JSON.stringify({model:p?p.model:h,messages:b.length>0?b:i,temperature:.6,max_tokens:4096})});if(!v.ok){let k=await v.json().catch(()=>({}));throw new Error(k&&k.error&&k.error.message||`${t.toUpperCase()} HTTP ${v.status}`)}let q=(await v.json()).choices?.[0]||{},z=q.message||{},S=z.content||z.reasoning_content||q.text||q.delta?.content||"";if(typeof S=="object"&&(S=JSON.stringify(S)),!S||!String(S).trim())throw new Error(`Empty response payload from ${t.toUpperCase()} API.`);return{reply:String(S).trim()}}let qt=null,Ze=null,Oe=null,Ke=null,Z=()=>Ke||window.TDM?.state?.tabId||null,Bt=[];async function ua(t,e){if(!e)return;let a="doc_"+Date.now()+"_"+Math.random().toString(36).slice(2,6),i=(t||`Web Snippet ${new Date().toLocaleTimeString()}`).slice(0,60),d=N(e,a,i);return $.push({id:a,name:i,size:e.length,timestamp:Date.now(),chunks:d}),await Y(),Pt(),X(`\u{1F4BE} Saved "${i}" (${d.length} chunk${d.length===1?"":"s"}) to Vault`),i}function Sn(t,e,a){if(!t?.length)return;let i=document.createElement("div");i.className="gcb-msg bot";let d=t.map((p,c)=>{let b=p.fields?.length?`<div style="margin-top:4px;font-size:0.74rem;opacity:0.85"><strong>Fields:</strong> ${p.fields.map(v=>`<code>${K(v.name)}</code> (${K(v.type)})`).join(", ")}</div>`:"";return`<div style="margin-top:6px;padding:7px 9px;border-radius:6px;background:rgba(255,255,255,0.04);border:1px solid rgba(148,163,184,0.22)">
                <div style="display:flex;align-items:center;gap:6px;justify-content:space-between">
                    <span><strong>[${c+1}] &lt;${K(p.tag)}&gt;</strong> <code>${K(p.selector)}</code></span>
                    <button class="gcb-img-btn" data-save-sec="${c}">\u{1F4BE} Save</button>
                </div>
                ${p.heading?`<div style="font-weight:600;margin-top:3px">${K(p.heading)}</div>`:""}
                <div style="margin-top:4px;font-size:0.76rem;white-space:pre-wrap;max-height:110px;overflow:auto;opacity:0.9">${K(p.text.slice(0,500))}${p.text.length>500?"\u2026":""}</div>
                ${b}
            </div>`}).join("");i.innerHTML=`
            <div class="gcb-avatar">\u{1F4E6}</div>
            <div class="gcb-msg-wrap">
                <div class="gcb-bubble">
                    Extracted <strong>${t.length}</strong> matching section${t.length>1?"s":""} for <code>${K(a)}</code>:
                    ${d}
                </div>
            </div>
        `,Oe={name:`${a} (${new URL(e).hostname})`,text:t.map((p,c)=>`## [${c+1}] <${p.tag}> ${p.selector}
URL: ${e}
${p.heading?"Heading: "+p.heading+`
`:""}
${p.text}`).join(`

---

`)},i.querySelectorAll("[data-save-sec]").forEach(p=>{p.onclick=async()=>{let c=t[Number(p.dataset.saveSec)];if(!c)return;let b=`URL: ${e}
Selector: ${c.selector}
Tag: <${c.tag}>
${c.heading?"Heading: "+c.heading+`
`:""}
${c.text}`,v=await ua(`${c.heading||a} \u2014 ${c.tag}`,b);p.textContent="\u2713 Saved",p.disabled=!0,x("assistant",`\u{1F4BE} Saved **${v}** to your Knowledge Vault (indexed for future AI chats).`)}});let h=Se();h.appendChild(i),h.scrollTop=h.scrollHeight}function ma(t,e){if(!t?.length)return;let a=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"),i=document.createElement("div");i.className="gcb-msg bot";let d=t.map((v,B)=>{let q=v.rows||[],z=q[0]||[],S=q.slice(1,20),k=`<table><thead><tr>${z.map(U=>`<th>${a(U)}</th>`).join("")}</tr></thead><tbody>${S.map(U=>`<tr>${U.map(V=>`<td>${a(V)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;return`<div style="margin-top:8px;padding:7px 9px;border-radius:6px;background:rgba(255,255,255,0.03);border:1px solid rgba(148,163,184,0.22);overflow-x:auto">
                <div style="display:flex;align-items:center;gap:6px;justify-content:space-between;margin-bottom:4px">
                    <span style="font-size:0.74rem;font-weight:700">\u{1F4CA} ${v.kind==="grid"?"Data Grid":"Table"} #${B+1} (${q.length} rows)</span>
                    <div style="display:flex;gap:4px;align-items:center">
                        <input type="text" class="gcb-op-input" data-tbl-filter="${B}" placeholder="Filter rows\u2026" style="max-width:110px;padding:2px 6px;font-size:0.65rem" />
                        <button class="gcb-img-btn" data-tbl-csv="${B}">\u2B07 CSV</button>
                        <button class="gcb-img-btn" data-tbl-json="${B}">\u2B07 JSON</button>
                        <button class="gcb-img-btn" data-tbl-save="${B}">\u{1F4BE} Save</button>
                    </div>
                </div>
                ${k}
                ${q.length>21?`<div style="font-size:0.7rem;opacity:0.7;margin-top:4px">Showing first 20 of ${q.length-1} data rows (download CSV/JSON for all)</div>`:""}
            </div>`}).join("");i.innerHTML=`<div class="gcb-avatar">\u{1F4CA}</div><div class="gcb-msg-wrap"><div class="gcb-bubble">Extracted <strong>${t.length}</strong> table${t.length>1?"s":""} <em>(\u{1F5A5}\uFE0F Local \xB7 0 tok)</em>:${d}</div></div>`;let h=v=>v.map(B=>B.map(q=>{let z=String(q??"");return/[",\n]/.test(z)?`"${z.replace(/"/g,'""')}"`:z}).join(",")).join(`
`),p=v=>{if(v.length<2)return JSON.stringify(v,null,2);let B=v[0];return JSON.stringify(v.slice(1).map(q=>B.reduce((z,S,k)=>(z[S||`col_${k+1}`]=q[k]??"",z),{})),null,2)},c=(v,B,q)=>{let z=document.createElement("a");z.href=URL.createObjectURL(new Blob([B],{type:q})),z.download=v,z.click()};i.querySelectorAll("[data-tbl-csv]").forEach(v=>v.onclick=()=>c(`table-${Date.now()}.csv`,h(t[Number(v.dataset.tblCsv)].rows),"text/csv")),i.querySelectorAll("[data-tbl-json]").forEach(v=>v.onclick=()=>c(`table-${Date.now()}.json`,p(t[Number(v.dataset.tblJson)].rows),"application/json")),i.querySelectorAll("[data-tbl-save]").forEach(v=>v.onclick=async()=>{let B=t[Number(v.dataset.tblSave)],q=await ua(`Table (${B.rows.length} rows)`,`URL: ${e}

${h(B.rows).slice(0,6e3)}`);v.textContent="\u2713 Saved",v.disabled=!0,x("assistant",`\u{1F4BE} Saved **${q}** to Knowledge Vault.`)}),i.querySelectorAll("[data-tbl-filter]").forEach(v=>{v.addEventListener("input",()=>{let B=v.value.trim().toLowerCase(),q=v.closest("div")?.parentElement?.nextElementSibling;!q||q.tagName!=="TABLE"||q.querySelectorAll("tbody tr").forEach(z=>{z.style.display=!B||z.textContent.toLowerCase().includes(B)?"":"none"})})}),Oe={name:`Tables (${t.length})`,text:h(t[0].rows).slice(0,6e3)};let b=Se();b.appendChild(i),b.scrollTop=b.scrollHeight}function $n(t,e,a="",i=""){let d=document.createElement("div");d.className="gcb-msg bot";let h=window.TDMAU?.steps?.length||0;d.innerHTML=`
            <div class="gcb-avatar">\u{1F9ED}</div>
            <div class="gcb-msg-wrap">
                <div class="gcb-bubble" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                    <button class="gcb-img-btn" data-nav="back">\u2190 Back</button>
                    <button class="gcb-img-btn" data-nav="save-flow" ${h?"":"disabled"}>\u{1F4BE} Save Flow (${h})</button>
                    <button class="gcb-img-btn" data-nav="summarize" style="border-color:rgba(56,189,248,0.45);color:#7dd3fc">\u2728 Summarize (~180 tok)</button>
                    <span style="font-size:0.72rem;opacity:0.75">\u{1F5A5}\uFE0F Local \xB7 0 tok</span>
                </div>
            </div>
        `,d.querySelector('[data-nav="back"]').onclick=async()=>{let c=await new Promise(b=>{try{chrome.runtime.sendMessage({action:"aiGoBack",tabId:t},v=>b(v))}catch(v){b({ok:!1,error:v?.message||String(v)})}});if(c?.ok&&c.result){let b=window.TDM_AI_OP?.compactUrl?window.TDM_AI_OP.compactUrl(c.result.url):c.result.url;x("assistant",`\u2B05\uFE0F **Back to**: [${c.result.title||b}](${c.result.url})`)}else x("assistant",`\u26A0\uFE0F Could not go back: ${c?.error||"No history"}`)},d.querySelector('[data-nav="save-flow"]').onclick=async()=>{let c=window.TDMWS?.automation;if(!c)return;let b=await c.saveRecording();b&&x("assistant",`\u{1F4BE} Saved automation flow **"${b}"** (replay anytime at 0 AI tokens).`)},d.querySelector('[data-nav="summarize"]').onclick=()=>{let c=window.TDM_AI_OP?.compactUrl?window.TDM_AI_OP.compactUrl(e):e;D.value=`Summarize ${c} (${a}):

${String(i||"").slice(0,600)}`,Ve(!0)};let p=Se();p.appendChild(d),p.scrollTop=p.scrollHeight}async function Ut(t){if(!t)return;Ze=null,se("local","Local Click \xB7 0 tok"),x("assistant",`\u{1F5B1}\uFE0F Clicking **${t.tag.toUpperCase()}** \`${t.text}\` and checking the updated page\u2026`);let e=await new Promise(c=>{try{chrome.runtime.sendMessage({action:"aiClickAndResearch",tabId:t.tabId,selector:t.selector,frameId:t.frameId??0,query:t.query||""},b=>c(b))}catch(b){c({ok:!1,error:b?.message||String(b)})}});if(!e?.ok||!e.result){x("assistant",`\u26A0\uFE0F Could not click element: ${e?.error||"Unknown error"}`);return}let a=e.result;e.tabId&&(Ke=e.tabId);let i=window.TDM_AI_OP?.compactUrl?window.TDM_AI_OP.compactUrl(a.url):a.url;Bt.push({url:i,title:(a.title||i).slice(0,50),via:t.text.slice(0,30)}),Bt.length>4&&Bt.shift(),window.TDM_AI_OP?.saveTabContext?.(e.tabId,{url:i,title:a.title||"",trail:Bt,lastDigest:a.visibleText||""}),window.TDMAU&&Array.isArray(window.TDMAU.steps)&&(window.TDMAU.steps.push({enabled:!0,type:"click",selector:t.selector,frameUrl:i,tag:t.tag,text:t.text.slice(0,80),label:`AI: ${t.text.slice(0,40)}`,ts:Date.now(),url:i}),window.TDM?.emit?.("automationState",window.TDMWS?.automation?.getState?.()));let d=Bt.length>1?`\u{1F9ED} **Trail**: ${Bt.map(c=>`[${c.via}]`).join(" \u2192 ")}`:"",h=e.triggeredApis?.total?`\u{1F4E1} **Triggered ${e.triggeredApis.total} API(s)**${e.triggeredApis.errors?` (${e.triggeredApis.errors} error)`:" (all OK)"}${e.triggeredApis.endpoints?.length?`: \`${e.triggeredApis.endpoints.slice(0,3).join(" \xB7 ")}\``:""}`:"",p=[`\u{1F310} **${e.spawnedNewTab?"New Tab":"Page"}**: [${a.title||i}](${a.url})`,d,h,a.matches?.length?`**Key content (${a.matches.length}):**
${a.matches.slice(0,6).map(c=>`- ${c}`).join(`
`)}`:"",a.actionMap?.length?`**Next actions:** ${a.actionMap.slice(0,6).join(" \xB7 ")}`:""].filter(Boolean).join(`

`);x("assistant",p),$n(e.tabId,a.url,a.title,a.visibleText)}function qo(t,e,a){let i=t.slice(0,3).map(c=>({...c,tabId:e,query:a}));Ze={choices:i};let d=document.createElement("div");d.className="gcb-msg bot";let h=i.map((c,b)=>`
            <div style="display:flex;align-items:center;gap:6px;margin-top:6px;padding:6px 8px;border-radius:6px;background:rgba(255,255,255,0.04);border:1px solid ${c.isDestructive?"rgba(239,68,68,0.45)":"rgba(148,163,184,0.2)"}">
                <div style="flex:1;min-width:0">
                    <div><strong>[${b+1}] ${K(c.tag.toUpperCase())}</strong> <code>${K(c.text)}</code>${c.isDestructive?' <span style="color:#f87171;font-size:0.72rem;font-weight:700">\u26A0\uFE0F Destructive</span>':""}</div>
                    ${c.href?`<div style="font-size:0.72rem;opacity:0.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${K(c.href)}</div>`:""}
                </div>
                <button class="gcb-img-btn" data-pick-idx="${b}" style="background:${c.isDestructive?"rgba(239,68,68,0.2)":"rgba(34,197,94,0.2)"};border-color:${c.isDestructive?"rgba(239,68,68,0.5)":"rgba(34,197,94,0.5)"};color:${c.isDestructive?"#fecaca":"#86efac"}">\u2705 Click</button>
            </div>
        `).join("");d.innerHTML=`
            <div class="gcb-avatar">\u{1F3AF}</div>
            <div class="gcb-msg-wrap">
                <div class="gcb-bubble">
                    Found <strong>${i.length}</strong> matching clickable element${i.length>1?"s":""}. Choose one to click &amp; research <em>(or reply <strong>yes</strong> / <strong>1-${i.length}</strong>)</em>:
                    ${h}
                    <div style="margin-top:8px"><button class="gcb-img-btn" data-confirm="no">\u2715 Cancel</button></div>
                </div>
            </div>
        `,d.querySelectorAll("[data-pick-idx]").forEach(c=>{c.onclick=()=>{let b=i[Number(c.dataset.pickIdx)];d.querySelectorAll("button").forEach(v=>v.disabled=!0),Ut(b)}}),d.querySelector('[data-confirm="no"]').onclick=()=>{Ze=null,d.querySelectorAll("button").forEach(c=>c.disabled=!0),x("assistant","Cancelled \u2014 did not click.")};let p=Se();p.appendChild(d),p.scrollTop=p.scrollHeight}async function Ve(t=!1){try{return await Tn(t)}catch(e){J=!1,Ie("Error: "+(e?.message||String(e||"Command failed")))}finally{He()}}async function Tn(t=!1){if(J)return;let e=(qt||D.value||"").trim();if(!e)return;let a=e,i=typeof window<"u"?window.TDM_AI_OP:null;if(!t&&/^(?:\/clear|clear\s+(?:this\s+|current\s+)?chat)$/i.test(e)){D.value="",As();return}if(Ze?.choices?.length){let o=e.match(/^([1-3])$/);if(o&&Ze.choices[Number(o[1])-1]){let n=Ze.choices[Number(o[1])-1];D.value="",x("user",e),await Ut(n);return}if(/^(yes|y|ok|yeah|yep|confirm|click(\s+it)?|go\s+ahead)$/i.test(e)){let n=Ze.choices[0];D.value="",x("user",e),await Ut(n);return}if(/^(no|n|nope|cancel|stop)$/i.test(e)){D.value="",x("user",e),Ze=null,x("assistant","Cancelled \u2014 did not click.");return}Ze=null}let d=!t&&e.match(/^(close|switch\s+to)\s+(?:the\s+)?tab(?:\s+(.+))?$/i);if(d){let o=d[1].toLowerCase().startsWith("close")?"close":"switch",n=(d[2]||"").trim();D.value="",x("user",e);let l=Te?await Te.refresh():[],f=l.find(u=>u.id===Z())||l[0];if(n){let u=Number(n);Number.isInteger(u)&&u>=1&&l[u-1]?f=l[u-1]:f=l.find(A=>(A.title||"").toLowerCase().includes(n.toLowerCase())||(A.url||"").toLowerCase().includes(n.toLowerCase()))||f}if(!f){x("assistant","\u26A0\uFE0F No matching browser tab found.");return}o==="close"?(await F({action:"closeTab",tabId:f.id}),Ke===f.id&&(Ke=null),Te&&setTimeout(()=>Te.refresh(),150),x("assistant",`\u{1F5C2}\uFE0F Closed tab **${f.title||f.url}** *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`)):(Ke=f.id,await F({action:"switchTab",tabId:f.id}),Te&&Te.refresh(),x("assistant",`\u{1F500} Switched operator control to **${f.title||f.url}** *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`));return}if(!t&&/^(?:auto[\s-]?fill|fill)\s+(?:entire|all|the)?\s*forms?$/i.test(e)){D.value="",se("local","Local Auto-Fill \xB7 0 tok"),x("user",e);let o=Z(),n=await F({action:"autoFillForm",tabId:o});if(!n?.ok){x("assistant",`\u26A0\uFE0F Could not auto-fill form: ${n?.error||"Unavailable"}`);return}let l=(n.filled||[]).slice(0,12).map(f=>`- \`${f.label}\`: **${f.value}**`).join(`
`);x("assistant",`\u26A1 **Auto-filled ${n.count||0} form field(s)** *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*${l?`

${l}`:""}`);return}if(!t&&/^(?:show|get|watch|list)\s+(?:all\s+)?(?:the\s+)?(?:console\s+|page\s+|runtime\s+)?errors?$/i.test(e)){D.value="",se("local","Local Errors \xB7 0 tok"),x("user",e);let o=Z(),n=Array.isArray(window.TDM?.state?.all)?window.TDM.state.all:[];if(!n.length&&o){let u=await F({action:"getAPIs",tabId:o,sinceSeq:0});Array.isArray(u?.requests)&&(n=u.requests)}let l=n.filter(u=>u.type==="error"||u.statusCode>=400||u.statusCode===0||!!u.error),f=Se();Gs(f,l,u=>{let A=JSON.stringify({type:u.type,url:u.url,method:u.method,statusCode:u.statusCode,error:u.error,message:u.message,responseBody:u.responseBody},null,2).slice(0,1500);D.value=`Diagnose and fix this error:
${A}`,Ve(!0)},()=>{f.scrollTop=f.scrollHeight});return}if(!t&&/^(?:take\s+(?:a\s+)?)?(?:screenshot|screen\s*shot|capture\s+(?:tab|page|screen))$/i.test(e)){D.value="",se("local","Local Screenshot \xB7 0 tok"),x("user",e);let o=Z(),n=await F({action:"captureScreenshot",tabId:o});if(!n?.ok||!n.dataUrl){x("assistant",`\u26A0\uFE0F Cannot capture screenshot: ${n?.error||"Make sure an http(s) tab is active"}`);return}let l=Se();Hs(l,n.dataUrl,()=>{l.scrollTop=l.scrollHeight});return}if(!t&&/^(?:(?:get|show|list|view|inspect)\s+(?:all\s+)?(?:the\s+)?)(?:storage|cookies?|local\s*storage|session\s*storage)(?:\s+(?:of|on|in|from)\s+(?:this|the)\s+(?:page|tab))?$/i.test(e)){D.value="",se("local","Local Storage \xB7 0 tok"),x("user",e);let o=Z(),n=await F({action:"getTabStorage",tabId:o});if(!n?.ok){x("assistant",`\u26A0\uFE0F Cannot inspect storage on this tab: ${n?.error||"Restricted or unavailable tab"}`);return}let l=Se();Vs(l,n.data||{},()=>{l.scrollTop=l.scrollHeight});return}if(!t&&/^(?:(?:get|show|list|find|check)\s+(?:all\s+)?(?:the\s+)?)?broken\s+(?:images?|imgs?|pictures?)(?:\s+(?:of|on|in|from)\s+(?:this|the)\s+(?:page|tab))?$/i.test(e)){D.value="",se("local","Local Broken Images \xB7 0 tok"),x("user",e);let o=Z(),n=await F({action:"operatorQueryElements",tabId:o,kind:"brokenimages"});if(!n?.ok){x("assistant",`\u26A0\uFE0F Cannot check broken images on this tab: ${n?.error||"Restricted or unavailable tab"}`);return}let l=n.data?.items||[];if(!l.length){x("assistant","\u2705 **No broken images found** on this page! All visible `<img>` elements have valid dimensions. *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*");return}let f=Se();Wo(f,"brokenimages",l,o,F,()=>{f.scrollTop=f.scrollHeight});return}let h=!t&&e.match(/^(?:(?:get|show|list|find|extract|give)\s+(?:me\s+)?)?(?:all\s+)?(?:the\s+)?(dropdowns?|selects?|buttons?|checkbox(?:es)?|radios?|toggles?|switch(?:es)?|search\s*box(?:es)?|text\s*box(?:es)?|text\s*areas?|inputs?|fields?|links?|forms?|emails?|phones?|phone\s*numbers?|contacts?)(?:\s+(?:of|on|in|from)\s+(?:this|the)\s+(?:page|tab))?$/i);if(h){let o=h[1].toLowerCase(),n=/email|phone|contact/.test(o)?"contacts":/checkbox|radio|toggle|switch/.test(o)?"checkboxes":/dropdown|select/.test(o)?"dropdowns":/button/.test(o)?"buttons":/search/.test(o)?"searchboxes":/text\s*box|text\s*area/.test(o)?"textboxes":/link/.test(o)?"links":/form/.test(o)?"forms":"inputs";D.value="",se("local",`Local ${n} \xB7 0 tok`),x("user",e),rt("SCAN",`Scanning page for ${n}\u2026`);let l=Z(),f=await F({action:"operatorQueryElements",tabId:l,kind:n});if(He(),!f?.ok){x("assistant",`\u26A0\uFE0F Cannot inspect ${n} on this tab: ${f?.error||"Restricted or unavailable tab"}`);return}let u=Se();n==="contacts"?js(u,f.data||{},()=>{u.scrollTop=u.scrollHeight}):Wo(u,n,f.data?.items||[],l,F,()=>{u.scrollTop=u.scrollHeight});return}let p=!t&&e.match(/^(?:wait(?:\s+until|\s+for)?)\s+(?:text\s+)?["']?(.+?)["']?$/i);if(p){let o=/^(?:network\s+idle|page\s+load|ready|idle|settle)$/i.test(p[1].trim())?"":p[1].trim();D.value="",se("local","Local Wait \xB7 0 tok"),x("user",e);let n=await new Promise(l=>{try{chrome.runtime.sendMessage({action:"aiWaitForReady",tabId:Z(),text:o,timeoutMs:6e3},f=>l(f))}catch(f){l({ok:!1,error:f?.message||String(f)})}});n?.ok?x("assistant",o?n.foundText?`\u23F1\uFE0F **Ready**: \`${o}\` is visible on [${n.title||n.url}](${n.url}) *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F Timed out waiting for \`${o}\` on ${n.url}`:`\u23F1\uFE0F **Page settled** (network idle + DOM ready) on [${n.title||n.url}](${n.url}) *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`):x("assistant",`\u26A0\uFE0F Wait failed: ${n?.error||"Unavailable"}`);return}let c=!t&&i?.parseVerifyCommand?i.parseVerifyCommand(e):null;if(c){D.value="",se("local","Local Verify \xB7 0 tok"),x("user",e);let o=await new Promise(w=>{try{chrome.runtime.sendMessage({action:"aiVerifyPage",tabId:Z(),text:c.text},_=>w(_))}catch(_){w({ok:!1,error:_?.message||String(_)})}}),n=!!(o?.ok&&o.result?.found),l=Array.isArray(window.TDM?.state?.all)?window.TDM.state.all:[],f=Date.now(),u=l.filter(w=>f-(w.timestamp||0)<6e4&&(w.type==="error"||w.statusCode>=400||w.statusCode===0||!!w.error));window.TDMAU&&Array.isArray(window.TDMAU.steps)&&(window.TDMAU.steps.push({enabled:!0,type:"assertText",text:c.text,label:`Verify: ${c.text}`,ts:Date.now(),url:o?.result?.url||""}),window.TDM?.emit?.("automationState",window.TDMWS?.automation?.getState?.()));let A=c.checkErrors?u.length?`
- \u274C **Network/JS Errors**: ${u.length} error(s) in last 60s`:`
- \u2705 **Network/JS Errors**: 0 errors in last 60s`:u.length?`
- \u2139\uFE0F Recent errors observed: ${u.length}`:"";x("assistant",`${n&&(!c.checkErrors||!u.length)?"\u2705 **Verification Passed**":"\u274C **Verification Failed**"} *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*
- ${n?"\u2705":"\u274C"} Text \`${c.text}\` ${n?"found":"not found"} on page${A}`);return}if(!t&&/^(?:re?fresh|re?load)(?:\s+(?:this|the)\s+(?:page|tab))?$/i.test(e)){D.value="",se("local","Local Reload \xB7 0 tok"),x("user",e),rt("NAV","Reloading target tab & awaiting load\u2026");let o=await new Promise(n=>{try{chrome.runtime.sendMessage({action:"aiReloadTab",tabId:Z()},l=>n(l))}catch(l){n({ok:!1,error:l?.message||String(l)})}});He(),x("assistant",o?.ok?`\u{1F504} **Reloaded**: [${o.title||o.url}](${o.url}) *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F Could not reload tab: ${o?.error||"Unknown error"}`);return}if(!t&&/^(?:go\s+back|back|previous\s+page)$/i.test(e)){D.value="",se("local","Local Back \xB7 0 tok"),x("user",e);let o=await new Promise(n=>{try{chrome.runtime.sendMessage({action:"aiGoBack",tabId:Z()},l=>n(l))}catch(l){n({ok:!1,error:l?.message||String(l)})}});x("assistant",o?.ok&&o.result?`\u2B05\uFE0F **Back to**: [${o.result.title||o.result.url}](${o.result.url}) *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F Could not go back: ${o?.error||"No history"}`);return}if(!t&&/^(?:go\s+forward|forward|next\s+page)$/i.test(e)){D.value="",se("local","Local Forward \xB7 0 tok"),x("user",e);let o=await new Promise(n=>{try{chrome.runtime.sendMessage({action:"aiGoForward",tabId:Z()},l=>n(l))}catch(l){n({ok:!1,error:l?.message||String(l)})}});x("assistant",o?.ok&&o.result?`\u27A1\uFE0F **Forward to**: [${o.result.title||o.result.url}](${o.result.url}) *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F Could not go forward: ${o?.error||"No forward history"}`);return}let b=!t&&i?.parseTrafficQueryCommand?i.parseTrafficQueryCommand(e):null;if(b){D.value="",se("local","Local API Tools \xB7 0 tok"),x("user",e),rt("API",b.action==="rerun"?"Executing API replay in tab\u2026":"Querying captured traffic & payloads\u2026");let o=Z(),n=[];if(o){let A=await F({action:"getAPIs",tabId:o,sinceSeq:0});Array.isArray(A?.requests)&&(n=A.requests)}!n.length&&Array.isArray(window.TDM?.state?.all)&&(n=window.TDM.state.all);let l=i?.filterRequestsByCriteria?i.filterRequestsByCriteria(n,b):[];if(!l.length){x("assistant",b.onlyErr?"\u2705 No matching failed API requests captured yet.":`\u{1F310} No captured API requests matched${b.keyword?` **${b.keyword}**`:""}. Interact with or reload the page first.`);return}let f=Se(),u=A=>{!T&&!je&&window.TDM?.selectRequest?(window.TDMWS?.switchModule?.("network"),window.TDM.selectRequest(A.id)):F({action:"openMainInspector",tabId:o,reqId:A.id})};if(b.action==="rerun"){let A=l[0];if(!o){x("assistant","\u26A0\uFE0F No controlled browser tab selected to replay this API.");return}let w={};for(let[Re,Ae]of Object.entries(A.requestHeaders||{}))/^(host|content-length|connection|origin|referer)$/i.test(Re)||(w[Re]=Ae);let _=A.requestBody!=null&&!["GET","HEAD"].includes(String(A.method||"GET").toUpperCase())?typeof A.requestBody=="string"?A.requestBody:JSON.stringify(A.requestBody):void 0,ee=await F({action:"executeInTab",tabId:o,fetchArgs:[A.url,{method:A.method||"GET",headers:w,..._?{body:_}:{}}]}),fe=ee?.result;if(!ee?.ok||!fe?.ok)x("assistant",`\u274C Rerun failed for \`${A.method||"GET"} ${A.url}\`: ${fe?.error||ee?.error||"Request failed"}`);else{let Re=fe.text||"";try{Re=JSON.parse(Re)}catch{}Tt(f,{title:`Rerun ${A.method||"GET"} \xB7 HTTP ${fe.status} (${fe.elapsed}ms)`,path:"$",matches:[Re],sourceUrl:A.url},()=>{f.scrollTop=f.scrollHeight})}Yo(f,[A],o,F,()=>{f.scrollTop=f.scrollHeight},u);return}if(b.action==="jsonpath"){let A=l[0],w=A.responseBody;if(w==null&&o&&!/^wss?:/i.test(A.url||"")){let ee={};for(let[Re,Ae]of Object.entries(A.requestHeaders||{}))/^(host|content-length|connection|origin|referer)$/i.test(Re)||(ee[Re]=Ae);let fe=await F({action:"executeInTab",tabId:o,fetchArgs:[A.url,{method:A.method||"GET",headers:ee}]});fe?.ok&&fe.result?.ok&&(w=fe.result.text)}if(typeof w=="string")try{w=JSON.parse(w)}catch{}if(w==null||typeof w!="object"){x("assistant",`\u26A0\uFE0F Selected request \`${A.url}\` does not have a JSON response body yet. Click **\u25B6 Run** on the card below to fetch it live.`),Yo(f,l.slice(0,5),o,F,()=>{f.scrollTop=f.scrollHeight},u);return}let _=[];try{_=i?.evalJsonPath?i.evalJsonPath(w,b.jsonPath||"$"):[w]}catch(ee){x("assistant",`\u26A0\uFE0F Invalid JSONPath \`${b.jsonPath}\`: ${ee?.message||ee}`);return}Tt(f,{title:`${A.method||"GET"} JSONPath`,path:b.jsonPath||"$",matches:_,sourceUrl:A.url},()=>{f.scrollTop=f.scrollHeight});return}Yo(f,l,o,F,()=>{f.scrollTop=f.scrollHeight},u);return}let v=!t&&e.match(/^(?:extract|get|show|list|grab|find)\s+(?:all\s+)?(?:the\s+)?(?:page\s+)?(images?|imgs?|pictures?|photos?|text|visible\s+text|links?|urls?|forms?|tables?)(?:\s+(?:from|on)\s+(?:this|the)\s+(?:page|tab))?$/i);if(v){let o=v[1].toLowerCase(),n=/img|image|picture|photo/.test(o)?"images":/text/.test(o)?"text":/link|url/.test(o)?"links":/form/.test(o)?"forms":"tables";D.value="",se("local",`Local ${n} \xB7 0 tok`),x("user",e);let l=Z();if(n==="tables"){let w=await F({action:"aiExtractTables",tabId:l}),_=w?.ok&&Array.isArray(w.tables)?w.tables:[];if(_.length||(_=((await F({action:"operatorQueryElements",tabId:l,kind:"tables"}))?.data?.items||[]).map(fe=>({kind:"table",rows:fe.rows||[]}))),!_.length){x("assistant","\u26A0\uFE0F No visible tables or data grids found on this page.");return}ma(_,w?.url||"");return}let f=await new Promise(w=>{try{chrome.runtime.sendMessage({action:"analyzePage",tabId:l,kind:n},_=>w(_))}catch(_){w({ok:!1,error:_?.message||String(_)})}});if(!f?.ok||f.result==null){x("assistant",`\u26A0\uFE0F Could not extract ${n}: ${f?.error||"Unavailable on this tab"}`);return}let u=f.result;if(n==="images"){let w=await F({action:"operatorQueryElements",tabId:l,kind:"images"}),_=w?.ok&&Array.isArray(w.data?.items)&&w.data.items.length?w.data.items:Array.isArray(u)?u.map(fe=>({src:fe.src,alt:fe.alt,width:fe.w,height:fe.h,kind:"img"})):[];if(!_.length){x("assistant","\u{1F5BC}\uFE0F No images found on this page.");return}let ee=Se();Fs(ee,me,_,()=>{ee.scrollTop=ee.scrollHeight});return}if(n==="text"){let w=String(u||"").trim();Oe={name:"Page Visible Text",text:w.slice(0,6e3)},x("assistant",`\u{1F4C4} **Extracted Text (${w.length.toLocaleString()} chars)** *(\u{1F5A5}\uFE0F Local \xB7 0 tok \u2014 type \`save this\` to store in Vault)*:

${w.slice(0,1500)}${w.length>1500?`

\u2026*(truncated)*`:""}`);return}if(n==="links"){let w=Array.isArray(u)?u.slice(0,15):[],_=`\u{1F517} **Extracted ${u.length} link(s)** *(showing ${w.length}, \u{1F5A5}\uFE0F Local \xB7 0 tok)*:

`+w.map((ee,fe)=>`${fe+1}. [${ee.text||ee.href}](${ee.href})`).join(`
`);Oe={name:`Links (${u.length})`,text:_},x("assistant",_);return}let A=JSON.stringify(u,null,2);Oe={name:`Extracted ${n}`,text:A.slice(0,6e3)},x("assistant",`\u{1F4E6} **Extracted ${n}** *(\u{1F5A5}\uFE0F Local \xB7 0 tok \u2014 type \`save this\` to store in Vault)*:
\`\`\`json
${A.slice(0,1600)}
\`\`\``);return}let B=!t&&e.match(/^(?:scroll\s+(up|down|left|right|top|bottom|to\s+top|to\s+bottom|to\s+.+)|page\s+(up|down))$/i);if(B){let o=(B[1]||B[2]||"").trim(),n=/^(up|down|left|right|top|bottom|to\s+top|to\s+bottom)$/i.test(o),l=o.replace(/^to\s+/i,"").toLowerCase();D.value="",se("local","Local Scroll \xB7 0 tok"),x("user",e);let f=await F({action:"aiScrollPage",tabId:Z(),dir:n?l:"down",targetText:n?"":o.replace(/^to\s+/i,"")});x("assistant",f?.ok?`\u2195\uFE0F **${f.msg}** *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F ${f?.error||"Scroll failed"}`);return}let q=!t&&e.match(/^(?:(?:set\s+)?zoom\s+(?:to\s+)?(in|out|reset|normal|\d+(?:\.\d+)?%?)|reset\s+zoom)$/i);if(q){let o=(q[1]||"reset").trim().toLowerCase(),n=o,l=null;if(o==="normal"||o==="reset")n="reset";else if(o!=="in"&&o!=="out"){n="set";let u=parseFloat(o);l=o.endsWith("%")||u>5?u/100:u}D.value="",se("local","Local Zoom \xB7 0 tok"),x("user",e);let f=await F({action:"aiZoomPage",tabId:Z(),mode:n,factor:l});x("assistant",f?.ok?`\u{1F50E} **Page zoom set to ${f.pct}%** *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F ${f?.error||"Zoom failed"}`);return}let z=!t&&e.match(/^(?:clear|remove|hide)\s+highlights?$|^unhighlight(?:\s+all)?$/i),S=!t&&!z&&e.match(/^highlight\s+(?:the\s+)?(selected\s+text|selection|section\s+.+|text\s+.+|["'].+["']|.+)$/i);if(z||S){let o=S?S[1].trim():"",n=/^(selected\s+text|selection)$/i.test(o),l=n?"":o.replace(/^(?:section|text)\s+/i,"").replace(/^["']|["']$/g,"").trim();D.value="",se("local","Local Highlight \xB7 0 tok"),x("user",e);let f=await F({action:"aiHighlightPage",tabId:Z(),mode:z?"clear":n?"selection":"query",query:l});x("assistant",f?.ok?`\u{1F58D}\uFE0F **${f.msg}** *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F ${f?.error||"Highlight failed"}`);return}let k=!t&&e.match(/^select\s+text\s+["']?(.+?)["']?$/i);if(k){D.value="",se("local","Local Select \xB7 0 tok"),x("user",e);let o=await F({action:"aiSelectPageText",tabId:Z(),query:k[1].trim()});x("assistant",o?.ok?`\u{1F524} **Selected text:** "${o.text}" *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F ${o?.error||"Text not found"}`);return}let U=!t&&e.match(/^copy\s+(?:the\s+)?(?:selected\s+text|selection|select\s+text)$/i),V=!t&&!U&&e.match(/^copy\s+(?:(?:the\s+)?(?:section|element|heading|paragraph|text)\s+["']?(.+?)["']?|["'](.+?)["'])$/i);if(U||V){let o=V?(V[1]||V[2]||"").trim():"";D.value="",se("local","Local Copy \xB7 0 tok"),x("user",e);let n=await F({action:"aiCopyPageText",tabId:Z(),mode:U?"selection":"query",query:o});if(n?.ok&&n.text){await wt(n.text);let l=n.text.length>260?`${n.text.slice(0,260)}\u2026`:n.text;x("assistant",`\u{1F4CB} **Copied ${n.label||"text"} to clipboard** *(${n.text.length} chars \xB7 \u{1F5A5}\uFE0F Local \xB7 0 tok)*:
\`\`\`
${l}
\`\`\``)}else x("assistant",`\u26A0\uFE0F ${n?.error||"Copy failed"}`);return}let oe=!t&&e.match(/^(check|uncheck|toggle)\s+(?:the\s+)?(?:checkbox\s+|box\s+|switch\s+|option\s+)?["']?(.+?)["']?$/i);if(oe&&!/^(?:for|that)\b/i.test(oe[2])){let o=oe[1].toLowerCase(),n=o==="check"?!0:o==="uncheck"?!1:null;D.value="",se("local","Local Toggle \xB7 0 tok"),x("user",e);let l=await new Promise(f=>{try{chrome.runtime.sendMessage({action:"aiToggleCheck",tabId:Z(),query:oe[2].trim(),desired:n},u=>f(u))}catch(u){f({ok:!1,error:u?.message||String(u)})}});x("assistant",l?.ok?`\u2611\uFE0F **${l.label}** is now **${l.checked?"checked":"unchecked"}** *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F ${l?.error||"Checkbox not found"}`);return}let te=!t&&i?.parseInspectElementCommand?i.parseInspectElementCommand(e):null;if(te){D.value="",se("local","Local Deep Inspect \xB7 0 tok"),x("user",e),rt("DOM",te.mode==="web-data"?"Extracting exposed JSON-LD, __NEXT_DATA__ & meta\u2026":`Deep inspecting ${te.query}\u2026`);let o=Z(),n=Se();if(te.mode==="web-data"){let f=await F({action:"operatorExtractWebData",tabId:o});if(He(),!f?.ok){x("assistant",`\u26A0\uFE0F Could not extract exposed page data: ${f?.error||"No response"}`);return}Qs(n,f,()=>{n.scrollTop=n.scrollHeight});return}if(te.mode==="find-text"){let f=await F({action:"operatorFindTextElements",tabId:o,query:te.query});He();let u=f?.ok&&Array.isArray(f.items)?f.items:[];if(!u.length){x("assistant",`\u26A0\uFE0F No visible page elements matched \`${te.query}\`.`);return}if(te.autoClick){let A=u[0],w=await F({action:"operatorElementAction",tabId:o,op:"click",selector:A.clickSelector||A.selector});if(w?.ok&&w.revealedJson!=null){Tt(n,{title:`Expanded JSON (${A.label||te.query})`,path:"$",matches:[w.revealedJson],sourceUrl:A.selector},()=>{n.scrollTop=n.scrollHeight});return}if(w?.ok&&w.revealedText){Oe={name:`Revealed (${A.label||te.query})`,text:w.revealedText},Qo(n,A.label||te.query,w.revealedText,()=>{n.scrollTop=n.scrollHeight});return}}Wo(n,`matches for "${te.query}"`,u,o,F,()=>{n.scrollTop=n.scrollHeight});return}let l=await F({action:"operatorInspectElement",tabId:o,query:te.query});if(He(),!l?.ok||!l.element){x("assistant",`\u26A0\uFE0F ${l?.error||`No element matched "${te.query}".`}`);return}Da(n,l.element,o,F,()=>{n.scrollTop=n.scrollHeight});return}let ne=!t&&i?.parseTableFilterCommand?i.parseTableFilterCommand(e):null;if(ne&&i?.filterTableRows){D.value="",se("local","Local Table Filter \xB7 0 tok"),x("user",e);let o=await new Promise(l=>{try{chrome.runtime.sendMessage({action:"aiExtractTables",tabId:Z()},f=>l(f))}catch(f){l({ok:!1,error:f?.message||String(f)})}});if(!o?.ok||!o.tables?.length){x("assistant","\u26A0\uFE0F No visible tables or data grids found on this page to filter.");return}let n=i.filterTableRows(o.tables,ne);if(!n.length){x("assistant",`\u26A0\uFE0F No rows matched **${ne.colHint}** ${ne.op} \`${ne.value}\`.`);return}if(ne.format==="json"){let l=Se(),f=n.flatMap(u=>{let A=u.rows[0]||[];return u.rows.slice(1).map(w=>A.reduce((_,ee,fe)=>(_[ee||`col_${fe+1}`]=w[fe]??"",_),{}))});Tt(l,{title:`Filtered Table Rows (${ne.colHint}: ${ne.value})`,path:"$",matches:[f],sourceUrl:o.url||""},()=>{l.scrollTop=l.scrollHeight});return}ma(n,o.url||"");return}if(!t&&/^(?:(?:get|extract|show|list|grab|export|read|give)\s+(?:me\s+)?(?:all\s+)?(?:the\s+)?)?(?:tabular\s+data|tables?\s+data|grid\s+data|tables?|grids?)(?:\s+(?:from|on|of|in)\s+(?:this|the)\s+(?:page|tab))?$/i.test(e)){D.value="",se("local","Local Tables \xB7 0 tok"),x("user",e);let o=await new Promise(n=>{try{chrome.runtime.sendMessage({action:"aiExtractTables",tabId:Z()},l=>n(l))}catch(l){n({ok:!1,error:l?.message||String(l)})}});if(!o?.ok||!o.tables?.length){x("assistant","\u26A0\uFE0F No visible tables or data grids found on this page.");return}ma(o.tables,o.url||"");return}if(!t&&/^(?:close|dismiss|hide)\s+(?:the\s+)?(?:popup|pop\s*up|modal|dialog|overlay|screen|alert)|^press\s+esc(?:ape)?$/i.test(e)){D.value="",se("local","Local Close \xB7 0 tok"),x("user",e);let o=await new Promise(n=>{try{chrome.runtime.sendMessage({action:"aiClosePopup",tabId:Z()},l=>n(l))}catch(l){n({ok:!1,error:l?.message||String(l)})}});x("assistant",o?.ok?`\u2716\uFE0F **Closed popup/modal** (${o.method}) *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F ${o?.error||"Could not close popup"}`);return}let tt=!t&&e.match(/^(?:do|click(?:\s+on)?|press|tap|trigger|hit)\s+(?:the\s+)?(?:button\s+|link\s+)?(.+?)(?:\s+(?:button|link))?$/i);if(tt&&!/^(?:record|stop|replay|save)\b/i.test(tt[1])){let o=tt[1].trim();D.value="",se("local","Local Find \xB7 0 tok"),x("user",e);let n=await new Promise(f=>{try{chrome.runtime.sendMessage({action:"aiFindElement",tabId:Z(),query:o},u=>f(u))}catch(u){f({ok:!1,error:u?.message||String(u)})}}),l=n?.ok&&Array.isArray(n.result?.matches)?n.result.matches:[];l.length===1&&!l[0].isDestructive?await Ut({...l[0],tabId:n.tabId,query:o}):l.length?qo(l,n.tabId,o):x("assistant",`\u26A0\uFE0F No visible clickable button or link matched \`${o}\` on this page.`);return}if(i&&/^\/profile(s)?\b/i.test(e)){if(D.value="",se("local"),/^\/profiles\b/i.test(e)){x("user",e);let l=await i.loadProfiles();x("assistant",l.length?`\u{1F510} **Saved Profiles (${l.length}):**
${l.map(f=>`- \`${f.name}\` (${f.username})`).join(`
`)}

Use: \`open https://site.com and login as ${l[0].name}\``:"No saved profiles yet. Save one with:\n`/profile save qa-user user@example.com MyPass123`");return}let o=e.match(/^\/profile\s+save\s+(\S+)\s+(\S+)\s+(.+)$/i);if(o){x("user",`/profile save ${o[1]} ${o[2]} [REDACTED]`),await i.saveProfile(o[1],o[2],o[3].trim()),x("assistant",`\u{1F510} Saved profile **\`${o[1]}\`** locally (0 AI tokens). Run \`login as ${o[1]}\` anytime.`);return}let n=e.match(/^\/profile\s+(?:del|delete|rm)\s+(\S+)$/i);if(n){x("user",e);let l=await i.deleteProfile(n[1]);x("assistant",l?`\u{1F5D1}\uFE0F Deleted profile **\`${n[1]}\`**.`:`\u26A0\uFE0F Profile \`${n[1]}\` not found.`);return}}let ve=!t&&i?i.parseProfileLoginCommand(e):null;if(ve){D.value="",se("local","Local Login \xB7 0 tok"),x("user",e);let n=(await i.loadProfiles()).find(A=>A.name.toLowerCase()===ve.profileName.toLowerCase());if(!n){x("assistant",`\u26A0\uFE0F Profile \`${ve.profileName}\` not found. Save it first:
\`/profile save ${ve.profileName} user@example.com YourPassword\``);return}let l=Z();if(ve.url){let A=await new Promise(w=>{try{chrome.runtime.sendMessage({action:"aiRunPageAndSearch",url:ve.url,query:"",tabId:l},_=>w(_))}catch(_){w({ok:!1,error:_?.message||String(_)})}});if(!A?.ok){x("assistant",`\u26A0\uFE0F Could not open ${ve.url}: ${A?.error||"Error"}`);return}l=A.tabId,Ke=A.tabId}let f=await new Promise(A=>{try{chrome.runtime.sendMessage({action:"aiFillField",tabId:l,fieldQuery:"username email",value:n.username,submit:!1},w=>A(w))}catch{A({ok:!1})}}),u=await new Promise(A=>{try{chrome.runtime.sendMessage({action:"aiFillField",tabId:l,fieldQuery:"password",value:n.password,submit:ve.shouldSubmit},w=>A(w))}catch{A({ok:!1})}});x("assistant",`\u{1F510} **Profile \`${n.name}\` applied** (\u{1F5A5}\uFE0F Local \xB7 0 tok):
- Username: ${f?.ok?"\u2705 filled":"\u26A0\uFE0F not found"}
- Password: ${u?.ok?"\u2705 filled (`[REDACTED]`)":"\u26A0\uFE0F not found"}${ve.shouldSubmit?`
- Submitted form`:""}`);return}let H=!t&&!Oo&&i?i.splitChainedCommands(e):[e];if(H.length>1){D.value="",x("user",e);for(let o of H){if(Ze){x("assistant","\u23F8\uFE0F Paused chain for confirmation before continuing remaining step(s).");break}D.value=o,Oo=!0;try{await Ve(!1)}finally{Oo=!1}}return}if(Oe&&/^(?:save\s+(?:this|it|details|element|div|section|data)|keep\s+this)$/i.test(e)){D.value="",x("user",e);let o=await ua(Oe.name,Oe.text);x("assistant",`\u{1F4BE} Saved **${o}** to your Knowledge Vault. You can ask questions about it anytime!`);return}let G=!t&&i?.parseFillCommand?i.parseFillCommand(e):null;if(G){let{fillUrl:o,pairs:n,shouldSubmit:l}=G;D.value="";let f=e;for(let w of n)/passw|pwd|secret|token|pin/i.test(w.fq)&&w.fv&&(f=f.split(w.fv).join("[REDACTED]"));x("user",f);let u=Z();if(o){let w=await new Promise(_=>{try{chrome.runtime.sendMessage({action:"aiRunPageAndSearch",url:o,query:"",tabId:u},ee=>_(ee))}catch(ee){_({ok:!1,error:ee?.message||String(ee)})}});if(!w?.ok){x("assistant",`\u26A0\uFE0F Could not open ${o}: ${w?.error||"Unknown error"}`);return}u=w.tabId,Ke=w.tabId}let A=[];for(let w=0;w<n.length;w++){let{fq:_,fv:ee}=n[w],fe=l&&w===n.length-1,Re=await new Promise(Ae=>{try{chrome.runtime.sendMessage({action:"aiFillField",tabId:u,fieldQuery:_,value:ee,submit:fe},Kt=>Ae(Kt))}catch(Kt){Ae({ok:!1,error:Kt?.message||String(Kt)})}});if(Re?.ok&&Re.filled){let Ae=Re.filled;window.TDMAU&&Array.isArray(window.TDMAU.steps)&&window.TDMAU.steps.push({enabled:!0,type:Ae.tag==="select"?"select":"input",selector:Ae.selector,value:Ae.isSecret?"{{secret}}":Ae.actualValue||ee,secret:!!Ae.isSecret,label:`AI fill: ${Ae.label||_}`,ts:Date.now(),url:Ae.url});let Kt=Ae.verified===!1?` *(\u26A0\uFE0F DOM readback: \`${Ae.actualValue||"empty"}\` \u2014 click field if framework reset it)*`:"";A.push(`\u2705 Filled **&lt;${Ae.tag}&gt;** (\`${Ae.selector}\`) with ${Ae.isSecret?"`[REDACTED]`":`\`${Ae.value||ee}\``}${fe?" and submitted":""}${Kt}`)}else A.push(`\u26A0\uFE0F Could not fill **${_}**: ${Re?.error||"Field not found"}`)}window.TDM?.emit?.("automationState",window.TDMWS?.automation?.getState?.()),x("assistant",A.join(`

`));return}let ie=!t&&e.match(/^(?:get\s+details\s+(?:from|of|for)|inspect|read|extract|show\s+details\s+(?:of|for))\s+(?:the\s+)?(.+?)\s*(?:div|section|card|panel|box|container|form|table|area)\b/i);if(ie){let o=ie[1].replace(/^["']|["']$/g,"").trim();D.value="",x("user",e);let n=await new Promise(f=>{try{chrome.runtime.sendMessage({action:"aiInspectSection",tabId:window.TDM?.state?.tabId||null,query:o},u=>f(u))}catch(u){f({ok:!1,error:u?.message||String(u)})}}),l=n?.ok&&n.result?.sections;if(!l?.length){x("assistant",`\u26A0\uFE0F No visible div/section matched \`${o}\` on this page.`);return}Sn(l,n.result.url||"",o);return}let W=typeof window<"u"?window.TDMWS?.automation:null;if(W&&/^\/(record|stop|replay|save)(\s|$)/i.test(e)){if(D.value="",/^\/record\b/i.test(e)){x("user",e);let o=await W.startRecording();x("assistant",o?"\u{1F534} **Recording started** on the target tab. Interact with the page, then run `/stop`, `/replay`, or `/save <name>`.":"\u26A0\uFE0F Could not start recording on the target tab.")}else if(/^\/stop\b/i.test(e)){x("user",e);let o=W.getState();o.playing&&await W.stopPlayback(),o.recording&&await W.stopRecording();let n=W.getState();x("assistant",`\u23F9 **Stopped.** Captured **${n.stepsCount} step(s)**. Run \`/replay\` to test or \`/save My Flow\` to save.`)}else if(/^\/replay\b/i.test(e)){x("user",e),x("assistant","\u25B6 **Replaying recorded steps\u2026**");let o=await W.replay();o&&x("assistant",`\u2705 Replay finished: **${o.passed}/${o.total} passed**${o.failed?`, **${o.failed} failed**`:""} (${o.totalMs} ms).`)}else if(/^\/save\b/i.test(e)){x("user",e);let o=e.replace(/^\/save\s*/i,"").trim(),n=await W.saveRecording(o||void 0);x("assistant",n?`\u{1F4BE} Saved flow **"${n}"**.`:"\u26A0\uFE0F Save cancelled or no recorded steps.")}return}let j=(o,n="")=>{if(o&&(Ke=o,Te&&Te.refresh(),!T&&!je))try{window.TDM?.setInspectedTab?.(o,n)}catch{}},be=(o,n)=>{!T&&!je&&window.TDMWS?.switchModule?(j(o),window.TDMWS.switchModule(n)):F({action:"openMainInspector",tabId:o,module:n})};if(!t&&/^(?:\/qa\b|run\s+(?:full\s+)?qa\b)/i.test(e)){let o=e.match(/^(?:\/qa|run\s+(?:full\s+)?qa)\s+(https?:\/\/[^\s]+|localhost(?::\d+)?(?:\/[^\s]*)?|127\.0\.0\.1(?::\d+)?(?:\/[^\s]*)?|[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?)/i),n=o&&i?.normalizeUrlInput?i.normalizeUrlInput(o[1]):null;D.value="",se("local","QA Pipeline \xB7 0 tok"),x("user",e),rt("QA","Running Flow Assertions + Full-Stack Audit\u2026");let l=Array.isArray(window.TDMAU?.steps)&&window.TDMAU.steps.length?window.TDMAU.steps:null,f=await F({action:"aiRunQaPipeline",url:n,tabId:Z(),steps:l});if(He(),!f?.ok){x("assistant",`\u26A0\uFE0F QA Pipeline failed: ${f?.error||"Unavailable"}`);return}j(f.tabId,f.url);let u=Se();Ks(u,f,A=>be(f.tabId,A),()=>{u.scrollTop=u.scrollHeight});return}if(!t&&/^(?:crawl(?:\s+(?:this|the)\s+(?:app|site|routes?|pages?))?|(?:scan|check)\s+all\s+(?:routes?|pages?))$/i.test(e)){D.value="",se("local","Route Crawler \xB7 0 tok"),x("user",e),rt("CRAWL","Crawling up to 7 same-origin routes\u2026");let o=await F({action:"aiCrawlRoutes",tabId:Z()});if(He(),!o?.ok){x("assistant",`\u26A0\uFE0F Route crawl failed: ${o?.error||"Unavailable"}`);return}let n=Se();Ws(n,o,l=>{D.value=`audit ${l}`,Ve(!1)},()=>{n.scrollTop=n.scrollHeight});return}if(!t&&/^(?:\/upload\b|(?:upload|attach|select)\s+(?:a\s+|another\s+)?file\b|(?:.*?\bfile\s+upload\b.*trigger.*|.*trigger.*\bfile\s+upload\b))/i.test(e)){D.value="",se("local","File Upload Bridge \xB7 0 tok"),x("user",e);let o=Z(),n=await F({action:"operatorQueryElements",tabId:o,kind:"files"}),l=n?.ok&&Array.isArray(n.data?.items)?n.data.items:[],f=Se();Ys(f,o,l,F,()=>{f.scrollTop=f.scrollHeight});return}let pe=!t&&e.match(/^(?:test|switch\s+to|resize\s+to|set\s+viewport(?:\s+to)?)\s+(mobile|tablet|desktop)\b/i);if(pe){let o=pe[1].toLowerCase();D.value="",se("local",`Viewport ${o} \xB7 0 tok`),x("user",e);let n=await F({action:"aiSetViewport",tabId:Z(),preset:o});x("assistant",n?.ok?`\u{1F4F1} **Viewport \u2192 ${o.toUpperCase()}** (${n.innerWidth}\xD7${n.innerHeight}px) \xB7 ${n.horizontalOverflow?`\u26A0\uFE0F **Horizontal overflow detected** (scrollWidth ${n.scrollWidth}px > ${n.innerWidth}px)`:"\u2705 No horizontal overflow"} *(\u{1F5A5}\uFE0F Local \xB7 0 tok)*`:`\u26A0\uFE0F Viewport resize failed: ${n?.error||"Unavailable"}`);return}let Ee=!t&&e.match(/^(?:(?:simulate|go|set)\s+(offline|online|timeout)|(?:disable|reset)\s+(offline|network))$/i);if(Ee){let o=(Ee[1]||"online").toLowerCase();D.value="",se("local",`Network ${o} \xB7 0 tok`),x("user",e);let n=await F({action:"aiSetNetworkMode",tabId:Z(),mode:o});x("assistant",n?.ok?o==="online"?"\u{1F7E2} **Network restored to ONLINE** (all simulation rules cleared).":`\u2708\uFE0F **Network set to ${o.toUpperCase()}** on controlled tab *(run \`go online\` to restore)*.`:`\u26A0\uFE0F Network toggle failed: ${n?.error||"Unavailable"}`);return}let ze=e.match(/^(?:open|run|visit|load|analyze|analyse|audit|inspect)\s+(https?:\/\/[^\s]+|localhost(?::\d+)?(?:\/[^\s]*)?|127\.0\.0\.1(?::\d+)?(?:\/[^\s]*)?|\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/[^\s]*)?|[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?)\b/i);if(!t&&(/^(?:(?:run|do|perform|show|get)\s+(?:a\s+|full\s+)?)?(?:audit|analyze|analyse|inspect|profile)(?:\s+(?:this|the)\s+(?:page|tab|site))?$/i.test(e)||/^(?:open|run|visit|load|analyze|analyse|audit|inspect)\s+(?:https?:\/\/[^\s]+|localhost(?::\d+)?(?:\/[^\s]*)?|[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s]*)?)(?:\s+(?:and|then|&)\s+(?:analyze|analyse|audit|inspect|check(?:\s+(?:perf|performance|a11y|seo|security))?))?$/i.test(e)&&/\b(?:analyze|analyse|audit|inspect|perf|performance|a11y|accessibility|seo|security)\b/i.test(e)||/^(?:check|run|show|audit|analyze|analyse)\s+(?:page\s+)?(?:perf|performance|a11y|accessibility|wcag|seo|meta(?:\s+tags)?|dom\s+health|full\s+audit|security(?:\s+audit)?)(?:\s+(?:of|on|for)\s+(?:this|the)\s+(?:page|tab))?$/i.test(e))){let o=ze?i?.normalizeUrlInput?i.normalizeUrlInput(ze[1]):/^https?:\/\//i.test(ze[1])?ze[1]:`https://${ze[1]}`:null,n=/\b(perf|performance|speed|timings?|vitals)\b/i.test(e)?"perf":/\b(a11y|accessibility|wcag)\b/i.test(e)?"a11y":/\b(seo|meta|headings?)\b/i.test(e)?"seo":/\b(security|headers?|owasp|vulnerabilit)\b/i.test(e)?"security":"full";D.value="",se("local","Extension Audit \xB7 0 tok"),x("user",e),rt("AUDIT","Profiling Performance, A11y, SEO & Security\u2026");let l=await F({action:"aiAuditPage",url:o,tabId:Z(),forceNew:/\bnew\s+tab\b/i.test(e)});if(He(),!l?.ok||!l.audit){x("assistant",`\u26A0\uFE0F Could not audit page: ${l?.error||"Unavailable on this tab"}`);return}j(l.tabId,l.url);let f=Se();Js(f,{tabId:l.tabId,url:l.url,title:l.title,audit:l.audit,focusKind:n},u=>be(l.tabId,u),()=>{f.scrollTop=f.scrollHeight}),Oe={name:`Audit (${l.title||l.url})`,text:JSON.stringify({url:l.url,perf:l.audit.perf,a11yCount:l.audit.a11y?.issues?.length||0,a11yTop:(l.audit.a11y?.issues||[]).slice(0,8),seo:l.audit.seo,requestsCount:l.audit.requests?.length||0},null,2).slice(0,6e3)};return}let qe=e.match(/(https?:\/\/[^\s]+|(?:open|run|visit|go\s+to|load|check)\s+(?:https?:\/\/)?(?:(localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/[^\s]*)?|([a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?)))/i),Dn=!t&&/^(?:check|find|look)\s+(?:for\s+)?(?:the\s+)?(?:button|link|element)?\s*(.+?)(?:\s+(?:on|in)\s+(?:this|the)\s+(?:page|tab))?$/i.test(e);if(!t&&(!!(qe&&/^(?:open|run|visit|go\s+to|load|fetch|search|find)\b/i.test(e))||/\b(?:search|find|scan|extract|check)\b.*\b(?:this\s+page|current\s+page|current\s+tab|the\s+page)\b/i.test(e)||Dn)){let o=null;if(qe){let _=qe[0].match(/https?:\/\/[^\s]+/i)?.[0]||qe[2]&&qe[0].replace(/^(?:open|run|visit|go\s+to|load|check)\s+/i,"").split(/\s+/)[0]||qe[3]||"";o=i?.normalizeUrlInput?i.normalizeUrlInput(_):/^https?:\/\//i.test(_)?_:_?`https://${_}`:null}let n=e.match(/\b(?:search(?:\s+for)?|find|look\s+for|check(?:\s+for)?|extract|about)\s+(.+?)(?:\s+(?:on|from|in)\s+(?:this|the)\s+(?:page|tab|site))?$/i),l=n?n[1].replace(/^(?:the\s+)?(?:button|link|element)\s+/i,"").replace(/^["']|["']$/g,"").trim():"";D.value="",x("user",e);let f=await new Promise(_=>{try{chrome.runtime.sendMessage({action:"aiRunPageAndSearch",url:o,query:l,tabId:Z(),forceNew:/\bnew\s+tab\b/i.test(e)},ee=>_(ee))}catch(ee){_({ok:!1,error:ee?.message||String(ee)})}});if(!f?.ok||!f.result){x("assistant",`\u26A0\uFE0F Could not run page search: ${f?.error||"Unknown error"}`);return}f.tabId&&j(f.tabId,f.result.url||"");let u=f.result,A=[`\u{1F310} **Page**: [${u.title||u.url}](${u.url})`,l?`\u{1F50E} **Query**: \`${l}\``:"",u.matches?.length?`**Matching snippets (${u.matches.length}):**
${u.matches.slice(0,8).map(_=>`- ${_}`).join(`
`)}`:"_No direct text matches found._",u.matchingLinks?.length?`**Matching links (${u.matchingLinks.length}):**
${u.matchingLinks.slice(0,6).map(_=>`- [${_.text||_.href}](${_.href})`).join(`
`)}`:""].filter(Boolean).join(`

`);if(x("assistant",A),l){let _=await new Promise(fe=>{try{chrome.runtime.sendMessage({action:"aiFindElement",tabId:f.tabId||window.TDM?.state?.tabId||null,query:l},Re=>fe(Re))}catch{fe(null)}}),ee=_?.ok&&Array.isArray(_.result?.matches)?_.result.matches:[];if(ee.length){qo(ee,_.tabId,l);return}}if(!!!r.keys?.[r.activeProvider||"gemini"]&&(r.activeProvider||"gemini")!=="ollama")return;e=`User asked: "${e}"

Distilled data from ${u.url} (${u.title}):
Matches:
${(u.matches||[]).slice(0,8).join(`
`)}

Excerpt:
${(u.visibleText||"").slice(0,1200)}

Answer concisely.`}if(e.startsWith("/image ")||e.startsWith("image: ")){let o=e.replace(/^\/(image|img)\s+/i,"").replace(/^image:\s*/i,"").trim();Cn(o);return}let Be=r.activeProvider||"gemini",Gt=r.keys[Be]||"",go=r.models[Be]||Wt[Be]?.[0]?.id||(Be==="groq"?"qwen/qwen3.8-27b":Be==="copilot"?"gpt-4o":"gemini-2.5-flash"),Fo=(o=>/^\/gold\b/i.test(o)||/\b(gold|silver|platinum|bullion|xau|xag)\b/i.test(o)?"gold":/^\/weather\b/i.test(o)||/\b(weather|temperature|forecast|climate)\b/i.test(o)?"openmeteo":/^\/aqi\b/i.test(o)||/^\/airquality\b/i.test(o)||/\b(air\s*quality|aqi|pm2\.5|pm10|pollution)\b/i.test(o)?"airquality":/^\/earthquake\b/i.test(o)||/^\/usgs\b/i.test(o)||/\b(earthquake|tremor|seismic|usgs)\b/i.test(o)?"usgs":/^\/crypto\b/i.test(o)||/\b(crypto|bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge)\b/i.test(o)?"crypto":/^\/fx\b/i.test(o)||/\b(fx|forex|exchange rate|currency rate)\b/i.test(o)||/\b(usd|eur|inr|gbp|jpy)\s*(?:to|in)\s*(usd|eur|inr|gbp|jpy)\b/i.test(o)?"frankfurter":/^\/holidays?\b/i.test(o)||/\b(public\s*holidays?|bank\s*holidays?)\b/i.test(o)?"holidays":/^\/country\b/i.test(o)||/\b(country\s*info|population\s*of|capital\s*of)\b/i.test(o)?"restcountries":/^\/fda\b/i.test(o)||/^\/drug\b/i.test(o)||/\b(fda|drug\s*recall|adverse\s*reaction)\b/i.test(o)?"openfda":/^\/trials?\b/i.test(o)||/^\/clinicaltrials\b/i.test(o)||/\b(clinical\s*trials?|study\s*on)\b/i.test(o)?"clinicaltrials":/^\/research\b/i.test(o)||/^\/openalex\b/i.test(o)||/\b(openalex|research\s*papers?|doi)\b/i.test(o)?"openalex":/^\/npm\b/i.test(o)||/\b(npm|node\s*package)\s+([a-zA-Z0-9_\-@/]+)/i.test(o)?"npm":/^\/pypi\b/i.test(o)||/\b(pypi|pip\s*package|python\s*package)\s+([a-zA-Z0-9_\-]+)/i.test(o)?"pypi":/^\/hn\b/i.test(o)||/^\/hackernews\b/i.test(o)||/\b(hacker\s*news|tech trends)\b/i.test(o)?"hackernews":/^\/cve\b/i.test(o)||/^\/security\b/i.test(o)||/\b(cve|cisa|vulnerabilit(?:y|ies)|zero-day)\b/i.test(o)?"cisa":/^\/wiki\b/i.test(o)||/according to wikipedia\b/i.test(o)?"wikipedia":/^\/worldbank\b/i.test(o)||/^\/economy\b/i.test(o)||/\bworld bank\b/i.test(o)?"worldbank":/^\/stock\b/i.test(o)?"alphavantage":/^\/(?:news|sports?)\b/i.test(o)||/\b(?:news|headlines?|breaking|sports?|sprots?|spors|cricket|football|soccer|nba|ipl|tennis|f1)\b/i.test(o)||/\btoday'?s?\b|\blatest\b/i.test(o)&&/\bnew\s+related\s+to\b/i.test(o)?"news":null)(a);if(Be==="custom"&&!String(r.endpoints?.custom||"").trim()){Ie("\u{1F517} Please set Custom AI Endpoint URL in Settings (\u2699\uFE0F)."),Io();return}if(!Gt&&Be!=="ollama"&&Be!=="custom"){if(Fo&&typeof chrome<"u"&&chrome.runtime?.sendMessage){D.value="",x("user",a),rt("DATA",`Fetching live ${Fo} feed (Zero-Key)\u2026`);let o=us(),n=await new Promise(l=>{chrome.runtime.sendMessage({action:"executeDataTool",tool:Fo,query:e,clientContext:o},f=>l(f?.ok?f.result:null))});if(He(),n?.text){x("assistant",n.text,"text",null,null,{queries:[a],sources:[{title:`\u26A1 Live Tool: ${n.tool}`,uri:n.source,snippet:n.text.slice(0,260)}]},`\u26A1 Tool: ${n.tool}`);return}}Ie(`\u{1F511} Please set API key for ${Be.toUpperCase()} in Settings (\u2699\uFE0F).`),Io();return}let Ls=zt(),Ms=!ue&&r.includeMemory!==!1,bo=[];if(st?.isEnabled("activeTab")&&window.TDM?.state?.tabUrl&&bo.push(`Active Tab: ${window.TDM.state.tabUrl}`),st?.isEnabled("selectedReq")&&window.TDM?.state?.selectedId){let o=(window.TDM.state.all||[]).find(n=>n.id===window.TDM.state.selectedId);o&&bo.push(`Selected API: ${o.method} ${o.url} (${o.statusCode??"pending"})`)}if(st?.isEnabled("pageErrors")&&Array.isArray(window.TDM?.state?.all)){let o=window.TDM.state.all.filter(n=>n.type==="error"||n.statusCode>=400).slice(0,3);o.length&&bo.push(`Recent Errors: ${o.map(n=>`${n.statusCode||"ERR"} ${n.url||n.message||""}`).join(" | ")}`)}bo.length&&!ue&&(e=`[Context]
${bo.join(`
`)}

${e}`);let jo=[],Is="";if(ue){let o=Z(),n=[];if(i?.loadTabContext){let u=await i.loadTabContext(o);if(u?.url||u?.lastDigest){let A=(u.trail||[]).map(w=>w.via).join(" -> ");n.push(`Tab: ${u.url} (${u.title})${A?`
Trail: ${A}`:""}${u.lastDigest?`
Excerpt: ${u.lastDigest.slice(0,500)}`:""}`)}}if(/\b(table|analytics|chart|metric|summary|report|rows?|records?|audit)\b/i.test(a)){let u=await F({action:"aiExtractTables",tabId:o});if(u?.ok&&Array.isArray(u.tables)&&u.tables.length){let A=u.tables.map((w,_)=>`Table ${_+1}:
${w.rows.slice(0,60).map(ee=>ee.join(" | ")).join(`
`)}`).join(`

`);Oe={name:`Tables (${u.tables.length})`,text:A.slice(0,6e3)}}}Oe?.text&&n.push(`[EXTRACTED PAGE DATA - ${Oe.name}]:
${Oe.text.slice(0,4200)}`);let[l,f]=await Promise.all([F({action:"aiGetActionMap",tabId:o}),F({action:"operatorQueryElements",tabId:o,kind:"inputs"})]);if(l?.ok&&l.result?.items?.length){jo=l.result.items;let u=jo.slice(0,35).map(A=>`[${A.idx}] ${A.tag.toUpperCase()} "${A.text}" (${A.selector})`);n.push(`[CLICKABLE ELEMENTS]:
${u.join(`
`)}`)}if(f?.ok&&f.data?.items?.length){let u=f.data.items.filter(A=>A.visible!==!1);if(u.length){let A=u.slice(0,15).map(w=>`- <${w.tag}${w.type?` type="${w.type}"`:""}> label="${w.label||w.name||w.selector}" selector="${w.selector}" value="${w.value||""}"`);n.push(`[VISIBLE INPUT FIELDS]:
${A.join(`
`)}`)}}n.length&&(e=`${n.join(`

`)}

Task: ${a}`),Is=`

[OPERATOR CONTROL CONTRACT]: You are operating directly inside TDM Browser Operator Mode with live DOM access. ONLY output JSON action lines when the user EXPLICITLY instructs a browser action (fill, set, change, type, click, press, select, open). If the user sends an unclear fragment, random word, or question without an action verb, DO NOT guess form fills or click random fields \u2014 reply briefly in plain English asking what they want. NEVER emit <think>, <tool_call>, <function=...>, or web_search XML tags. When an action IS explicitly requested, output compact JSON action lines (each JSON object on its own line) using ONLY visible fields/elements listed above:
{"fill": "<field label or selector>", "value": "<value>"}
{"click": <1-based CLICKABLE ELEMENTS index>}
{"clickText": "<button or link label>"}
{"clickSelector": "<selector>"}
(For <input type="date">, always format value as YYYY-MM-DD). When asked for analytics/charts/insights, compute them directly from the [EXTRACTED PAGE DATA] provided above.`}let Rn=Ms?Ls.messages.filter(o=>o.role!=="system").map(o=>o.content).join(" "):"",Pn=(r.systemPrompt||"")+" "+Rn+" "+e,Ds=Math.ceil(Pn.length/4);if(Ds>5e3&&!t){qt=e,ht(),cs&&(cs.textContent=`Your prompt + context contains approximately ~${Ds.toLocaleString()} input tokens (> 5,000 safety threshold). Sending this will consume high AI quota. Would you like to proceed or cancel?`),Lo&&(Lo.style.display="flex"),mt.classList.add("open");return}let ct=us(),Ht=Fo,Vt=!!Ht||/^\/search\s+/i.test(a)||/\b(search web|search google|check mdn|latest doc|docs for|find online)\b/i.test(a)||!ue&&(r.webSearch===!0||/https?:\/\//i.test(a)||/\b(today|tonight|yesterday|tomorrow|current\s*price|live\s*price|market\s*price|latest\s*price|news\s*today|today's)\b/i.test(a)),Ta="",Aa=null;if(r.autoRag!==!1&&$&&$.length>0){let o=O(e,2);o.length>0&&(Aa=`\u{1F4C1} Vault: ${[...new Set(o.map(l=>l.docName))].join(", ")}`,Ta=`[RELEVANT VAULT KNOWLEDGE]:
`+o.map(l=>`From Document "${l.docName}":
"${l.text}"`).join(`

`)+`

`)}qt=null,D.value="",ba(),J=!0,Nt(Ht?`\u26A1 Querying Live Data Tool: ${Ht.toUpperCase()}...`:Vt?"\u{1F310} STARAGENT querying live web sources...":Aa?"\u{1F4C1} STARAGENT analyzing Vault & synthesizing...":"\u26A1 STARAGENT synthesizing response...");let Ea="",Jt="",La=null,Ma=null;if(Ht)try{let o=await new Promise(n=>{typeof chrome<"u"&&chrome.runtime?.sendMessage?chrome.runtime.sendMessage({action:"executeDataTool",tool:Ht,query:e,clientContext:ct},l=>n(l?.ok?l.result:null)):n(null)});o&&o.text&&(Ma=`\u26A1 Tool: ${o.tool}`,Jt=o.text,La={title:`\u26A1 Live Tool: ${o.tool}`,uri:o.source,snippet:o.text.slice(0,300)},Ea=`[VERIFIED REAL-TIME DATA SOURCE - ${o.tool} (${o.source})]:
${o.text}
Use these exact, verified numbers and facts to answer the user query accurately without assumptions.

`,Nt(`\u26A1 STARAGENT synthesizing verified ${o.tool} data...`))}catch{}x("user",a,"text",null,null,null,Ma||Aa);let On=Ms?Ls.messages.filter(o=>o.role!=="system").map(o=>({role:o.role,content:o.content})):[{role:"user",content:e}],zn=`[SYSTEM NOTICE: CURRENT REAL-TIME TEMPORAL & GEOGRAPHIC CONTEXT]
Today's Date: ${ct.date}
Current Time: ${ct.time} (${ct.timezone})
Current Year: ${ct.year}
Browser Location: ${ct.city} (Lat: ${ct.latitude}, Lon: ${ct.longitude})
You are STARAGENT with live real-time internet search and zero-key API tools enabled. Never claim to lack internet access or current knowledge.

`,Nn=r.systemPrompt||P.systemPrompt,Ia=zn+Nn+Is;Ea&&(Ia+=`

`+Ea),Ta&&(Ia+=`

`+Ta);let kt=async o=>{if(!ue||!i?.parseAiActionPlan||!o)return;let n=i.parseAiActionPlan(o,jo);if(!n.length)return;let l=Z(),f=[];for(let u of n)if(u.type==="fill"){let A=await F({action:"aiFillField",tabId:l,fieldQuery:u.fieldQuery,value:u.value,submit:!1});if(A?.ok){let w=A.filled?.verified===!1?` *(\u26A0\uFE0F DOM readback: \`${A.filled?.actualValue||"empty"}\`)*`:"";f.push(`\u2705 Filled **${u.fieldQuery}** \u2192 \`${A.filled?.value||u.value}\`${w}`)}else f.push(`\u26A0\uFE0F Fill **${u.fieldQuery}**: ${A?.error||"failed"}`)}else if(u.type==="click"&&u.item)u.item.isDestructive?qo([u.item],l,u.item.text):await Ut({...u.item,tabId:l,query:u.item.text});else if(u.type==="clickText"&&u.query){let A=await F({action:"aiFindElement",tabId:l,query:u.query}),w=A?.ok&&Array.isArray(A.result?.matches)?A.result.matches:[];w.length===1&&!w[0].isDestructive?await Ut({...w[0],tabId:l,query:u.query}):w.length?qo(w,l,u.query):f.push(`\u26A0\uFE0F No clickable element matched **${u.query}**`)}else if(u.type==="clickSelector"){let A=await F({action:"operatorElementAction",tabId:l,op:"click",selector:u.selector});f.push(A?.ok?`\u2705 Clicked \`${u.selector}\``:`\u26A0\uFE0F Click \`${u.selector}\`: ${A?.error||"failed"}`);let w=Se();A?.ok&&A.revealedJson!=null?(Oe={name:`Revealed JSON (${u.selector})`,text:JSON.stringify(A.revealedJson,null,2).slice(0,6e3)},Tt(w,{title:`Expanded JSON (${u.selector})`,path:"$",matches:[A.revealedJson],sourceUrl:u.selector},()=>{w.scrollTop=w.scrollHeight})):A?.ok&&A.revealedText&&(Oe={name:`Revealed (${u.selector})`,text:A.revealedText},Qo(w,u.selector,A.revealedText,()=>{w.scrollTop=w.scrollHeight}))}f.length&&x("assistant",f.join(`
`))},Ct=o=>{if(!ue||!i?.parseAiActionPlan)return o;let n=String(o||"").replace(/<think>[\s\S]*?<\/think>/gi,"").replace(/<tool_call>[\s\S]*?<\/tool_call>/gi,"").replace(/```(?:json)?[\s\S]*?```/gi,"").replace(/\{\s*"(?:fill|click|clickText|clickSelector|steps|action|type)"\s*:[^}]+\}\s*/g,"").trim();return i.parseAiActionPlan(o,jo).length?n||"\u2699\uFE0F Executing requested browser actions\u2026":n||"\u26A0\uFE0F Could not determine an action from that input. Try `extract tables`, `fill <field> with <value>`, or `click <button>`."},Go=[{role:"system",content:Ia},...On],gt=o=>{if(!La)return o;let n=o||{queries:[],sources:[]};return n.sources||(n.sources=[]),n.sources.unshift(La),n},Rs=await C("tdm_settings")||{},Ho=Go;if(Rs.aiRedactPII!==!1&&window.TDMLib&&typeof window.TDMLib.redactPII=="function"){let o=0;Ho=Go.map(n=>{if(n.role==="system"||typeof n.content!="string")return n;let l=window.TDMLib.redactPII(n.content);return l!==n.content&&(o+=(l.match(/\[REDACTED /g)||[]).length),l===n.content?n:{...n,content:l}}),o&&X(`\u{1F512} ${o} sensitive value${o>1?"s":""} redacted before sending`)}let qn=Rs.aiStreaming!==!1&&!Vt&&!Ht&&typeof chrome<"u"&&chrome.runtime&&typeof chrome.runtime.connect=="function",Ps=r.endpoints?.[Be]||"",Vo=()=>{chrome.runtime.sendMessage({action:"aiCompletion",provider:Be,apiKey:Gt,model:go,endpointUrl:Ps,messages:Ho,webSearch:Vt,clientContext:ct},async o=>{let n=chrome.runtime.lastError;if(n||!o?.ok){try{let f=await so(Be,Gt,go,Ho,Vt);J=!1,Je();let u=(f.reply||"").trim()||Jt;if(!u){Ie("Error: Provider returned an empty response. Try switching model or rechecking Settings (\u2699\uFE0F).");return}x("assistant",Ct(u),"text",null,null,gt(f.grounding)),Ot(1,150),await kt(u)}catch(f){if(J=!1,Je(),Jt){x("assistant",Jt,"text",null,null,gt(null),Ma);return}let u=f?.message||o?.error||(n&&n.message!=="The message port closed before a response was received."?n.message:null)||"API key invalid or request failed. Please check AI Settings (\u2699\uFE0F).";Ie("Error: "+u)}return}J=!1,Je();let l=(o.result?.reply||"").trim()||Jt;if(!l){Ie("Error: Provider returned an empty response. Try again or switch model in Settings (\u2699\uFE0F).");return}x("assistant",Ct(l),"text",null,null,gt(o.result?.grounding)),Ot(1,o.result?.usage?.total_tokens||150),await kt(l)})},Bn=()=>{let o="",n=!1,l;try{l=chrome.runtime.connect({name:"tdm-ai-stream"})}catch{return Vo()}let f=()=>me.getElementById("gcbTyping")?.querySelector(".gcb-bubble"),u=()=>{let w=f();if(!w)return;w.innerHTML=at(o)+'<span class="gcb-dots"><span>.</span><span>.</span><span>.</span></span>';let _=Se();_&&(_.scrollTop=_.scrollHeight)},A=null;l.onMessage.addListener(w=>{if(!(!w||n)){if(w.type==="delta")o+=w.text||"",A||(A=requestAnimationFrame(()=>{A=null,u()}));else if(w.type==="done"){n=!0;try{l.disconnect()}catch{}J=!1,Je();let _=o.trim()||Jt;if(!_){Ie("Error: Provider returned an empty streamed response. Falling back or try again.");return}x("assistant",Ct(_),"text",null,null,gt(null)),Ot(1,w.usage?.total_tokens||Math.ceil((o.length+e.length)/4)),kt(_)}else if(w.type==="error"){n=!0;try{l.disconnect()}catch{}if(o.trim()){J=!1,Je();let _=o.trim();x("assistant",Ct(_),"text",null,null,gt(null)),Ie("Stream interrupted: "+w.error),kt(_)}else Vo()}}}),l.onDisconnect.addListener(()=>{if(!n)if(n=!0,o.trim()){let w=o.trim();J=!1,Je(),x("assistant",Ct(w),"text",null,null,gt(null)),kt(w)}else Vo()}),l.postMessage({action:"start",provider:Be,apiKey:Gt,model:go,endpointUrl:Ps,messages:Ho,temperature:.7})};try{if(typeof chrome<"u"&&chrome.runtime&&chrome.runtime.sendMessage)qn?Bn():Vo();else{let o=await so(Be,Gt,go,Go,Vt);J=!1,Je(),x("assistant",Ct(o.reply),"text",null,null,gt(o.grounding)),Ot(1,150),await kt(o.reply)}}catch(o){try{let n=await so(Be,Gt,go,Go,Vt);J=!1,Je(),x("assistant",Ct(n.reply),"text",null,null,gt(n.grounding)),Ot(1,150),await kt(n.reply)}catch(n){J=!1,Je(),Ie("Error: "+(n?.message||o?.message||"Failed to contact AI API"))}}}function An(){let t=zt();if(!t||!t.messages||t.messages.length===0){X("No messages to export");return}let e=`# STARAGENT - ${t.title||"Chat Session"}

`;e+=`*Exported on: ${new Date().toLocaleString()}*  
`,e+=`*Provider: ${t.provider||r.activeProvider} (${t.model||""})*

---

`;for(let h of t.messages){if(h.role==="system")continue;let p=h.role==="user"?"### \u{1F464} User":"### \u26A1 STARAGENT";e+=`${p}

${h.content}

`}let a=new Blob([e],{type:"text/markdown;charset=utf-8"}),i=URL.createObjectURL(a),d=document.createElement("a");d.href=i,d.download=`STARAGENT_Chat_${(t.title||"Session").replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,24)}_${Date.now()}.md`,d.click(),URL.revokeObjectURL(i),X("\u{1F4BE} Chat exported to Markdown!")}At&&At.addEventListener("click",()=>R.classList.toggle("open")),yo&&yo.addEventListener("click",()=>{if(T){window.__multiAiWidgetInjectedV3=!1,window.__tdmInjectedChatbot=!1,Me.remove();return}R.classList.remove("open")}),xo&&xo.addEventListener("click",t=>{t.stopPropagation(),R.classList.toggle("minimized")});let fa=me.querySelector(".gcb-header");if(fa){fa.addEventListener("click",c=>{R.classList.contains("minimized")&&!c.target.closest(".gcb-icon-btn")&&!c.target.closest(".gcb-theme-btn")&&R.classList.remove("minimized")});let t=!1,e=0,a=0,i=0,d=0;fa.addEventListener("mousedown",c=>{if(c.target.closest(".gcb-icon-btn")||c.target.closest("button")||c.target.closest("input")||c.target.closest("select"))return;t=!0,e=c.clientX,a=c.clientY;let b=R.getBoundingClientRect();i=b.left,d=b.top,R.style.bottom="auto",R.style.right="auto",R.style.left=i+"px",R.style.top=d+"px",R.style.transition="none"});let h=c=>{if(!t)return;let b=c.clientX-e,v=c.clientY-a;R.style.left=i+b+"px",R.style.top=d+v+"px"},p=()=>{t&&(t=!1,R.style.transition="")};me.addEventListener("mousemove",h),document.addEventListener("mousemove",h),me.addEventListener("mouseup",p),document.addEventListener("mouseup",p)}function ws(){let t=r.includeMemory!==!1;to&&(to.textContent=t?"\u{1F9E0} ON":"\u{1F9E0} OFF",to.style.color=t?"var(--gcb-primary)":"#64748b")}to&&to.addEventListener("click",()=>{r.includeMemory=r.includeMemory===!1,ae(),ws(),X(`\u{1F9E0} Context memory: ${r.includeMemory?"ENABLED":"OFF"}`)}),Ua&&Ua.addEventListener("click",()=>{ys("image")}),ls&&ls.addEventListener("click",()=>{qt&&D&&(D.value=qt),qt=null,Xe()}),ds&&ds.addEventListener("click",()=>{Xe(),Ve(!0)}),ho&&ho.addEventListener("click",()=>{Ve()});let no=g("gcbMicBtn"),Bo=g("gcbInputModeHint"),io=g("gcbVoicePauseRange"),ks=g("gcbVoicePauseVal"),En=D?.placeholder||"",Ln=Bo?.innerHTML||"",yt=null,et=!1,vt=!1,We=null,ro=null,ha=0,xa=0,_t=0;function Uo(t=!1){let e=typeof window<"u"?window.TDM_AI_OP:null;if(e?.resolveVoicePauseMs)return e.resolveVoicePauseMs(r.voicePauseSec??.7,t);let a=Number(r.voicePauseSec??.7),i=Number.isFinite(a)?Math.min(2,Math.max(.1,Math.round(a*10)/10)):.7,d=Math.round(i*1e3);return{seconds:i,delayMs:t?Math.min(2e3,Math.max(200,Math.round(d*1.35))):d}}function Cs(){let{seconds:t}=Uo(!1);io&&(io.value=t.toFixed(1)),ks&&(ks.textContent=`${t.toFixed(1)}s`)}io?.addEventListener("input",()=>{let t=Math.min(2,Math.max(.1,Math.round(Number(io.value)*10)/10));r.voicePauseSec=t,Cs(),et&&_o(!0)}),io?.addEventListener("change",()=>{let{seconds:t}=Uo(!1);r.voicePauseSec=t,ae(),X(`\u{1F399}\uFE0F Voice pause set to ${t.toFixed(1)}s`)});function _o(t){let{seconds:e}=Uo(!1);no&&(no.classList.toggle("listening",t),no.innerHTML=t?'<span class="gcb-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></span>':"\u{1F399}\uFE0F",no.title=t?"LIVE listening (Auto-Fetch ON) \u2014 Click or say 'stop listening'":"Voice Input (Click for continuous live listening)"),D&&(D.classList.toggle("voice-live",t),D.placeholder=t?`\u{1F399}\uFE0F LIVE listening \u2014 speak anytime, pause ${e.toFixed(1)}s to auto-fetch...`:En),Bo&&(t?Bo.textContent=`\u{1F534} LIVE Voice (${e.toFixed(1)}s pause) \xB7 Say 'stop listening'`:Bo.innerHTML=Ln)}function Mn(){We&&(clearTimeout(We),We=null),ro&&(clearTimeout(ro),ro=null)}function Ft(t=!1){if(vt=!0,et=!1,Mn(),_o(!1),yt){try{yt.onend=null,yt.stop()}catch{}yt=null}t||X("\u{1F399}\uFE0F Live voice listening stopped")}async function Ss(){if(We&&(clearTimeout(We),We=null),!et||!D)return;let t=typeof window<"u"?window.TDM_AI_OP:null,e=(D.value||"").trim();if(!e)return;let a=t?.normalizeVoiceCommand?t.normalizeVoiceCommand(e):e;if(/^(?:stop\s+listening|stop\s+voice|turn\s+off\s+mic|mic\s+off)$/i.test(a)){D.value="",Ft();return}if(J){We=setTimeout(Ss,450);return}let i=/^(?:tables?|buttons?|links?|images?|contacts?|dropdowns?|checkboxes?|textboxes?|errors?|traffic|screenshot|storage|refresh|back|forward|audit|crawl|\/qa|\/upload|\/clear)$/i;if(!/\s/.test(a)&&!i.test(a)){D.value="",X(`\u{1F399}\uFE0F Ignored stray word "${a}" \u2014 speak a full command or press Enter manually`);return}ha=xa,D.value=a,D.dispatchEvent(new Event("input",{bubbles:!0})),await Ve()}function ya(){if(!et||vt)return;let t=window.SpeechRecognition||window.webkitSpeechRecognition;if(!t)return;let e=typeof window<"u"?window.TDM_AI_OP:null;try{let a=new t;yt=a,ha=0,xa=0,a.continuous=!0,a.interimResults=!0,a.maxAlternatives=3,a.lang=navigator.language||"en-US",a.onresult=i=>{if(!et||vt||typeof speechSynthesis<"u"&&speechSynthesis.speaking)return;_t=0,xa=i.results.length;let d=[],h="",p=!1;for(let v=ha;v<i.results.length;v++){let B=i.results[v];if(B.isFinal){p=!0;let q=[];for(let S=0;S<B.length;S++)q.push(B[S]);let z=e?.pickBestVoiceTranscript?e.pickBestVoiceTranscript(q):B[0]?.transcript||"";z.trim()&&d.push(z.trim())}else h+=B[0]?.transcript||""}let c=[d.join(" "),h.trim()].filter(Boolean).join(" ").trim(),b=e?.normalizeVoiceCommand?e.normalizeVoiceCommand(c):c;if(D&&b&&(D.value=b,D.dispatchEvent(new Event("input",{bubbles:!0}))),We&&(clearTimeout(We),We=null),b){let v=!p||!!h.trim(),{delayMs:B}=Uo(v);We=setTimeout(Ss,B)}},a.onerror=i=>{let d=i?.error||"error";if(d==="not-allowed"||d==="service-not-allowed"){Ft(!0),Ie("\u{1F399}\uFE0F Microphone access denied. Allow microphone in Chrome settings.");return}if(d==="audio-capture"){Ft(!0),Ie("\u{1F399}\uFE0F No active microphone device found.");return}d!=="no-speech"&&d!=="aborted"&&(_t++,_t>=4&&(Ft(!0),Ie(`\u{1F399}\uFE0F Voice stopped after repeated errors: ${d}`)))},a.onend=()=>{yt=null,et&&!vt?ro=setTimeout(()=>{et&&!vt&&ya()},220):_o(!1)},a.start()}catch(a){yt=null,_t++,_t>=3?(Ft(!0),Ie(`\u{1F399}\uFE0F Could not start voice input: ${a?.message||a}`)):et&&!vt&&(ro=setTimeout(ya,400))}}no?.addEventListener("click",async()=>{if(et){Ft();return}if(!(window.SpeechRecognition||window.webkitSpeechRecognition)){Ie("\u{1F399}\uFE0F Speech Recognition is not supported in this browser.");return}try{navigator.mediaDevices?.getUserMedia&&(await navigator.mediaDevices.getUserMedia({audio:!0})).getTracks().forEach(a=>a.stop())}catch(e){Ie(`\u{1F399}\uFE0F Microphone permission blocked or unavailable (${e?.name||"Allow mic access in Chrome settings"}).`);return}vt=!1,et=!0,_t=0,_o(!0),X("\u{1F399}\uFE0F Live Voice ON \u2014 speak commands freely (auto-fetches on pause)"),ya()});let De=g("gcbQuickOps"),va=g("gcbOpsPrev"),wa=g("gcbOpsNext"),co=g("gcbOpsToggleDrawer"),ka=g("gcbOpsDrawer"),In=g("gcbOpsDrawerClose"),Ca=g("gcbOpsSearch"),$s=g("gcbOpsCats"),jt=g("gcbOpsGrid"),Sa="all";function lo(){if(!De)return;let t=Math.max(0,De.scrollWidth-De.clientWidth);va&&(va.disabled=De.scrollLeft<=2),wa&&(wa.disabled=De.scrollLeft>=t-2)}function $a(){if(!jt||!De)return;let t=(Ca?.value||"").trim().toLowerCase();jt.innerHTML="";let e=Array.from(De.querySelectorAll(".gcb-op-pill"));for(let a of e){let i=a.dataset.cat||"nav";if(Sa!=="all"&&i!==Sa)continue;let d=`${a.textContent||""} ${a.title||""} ${a.dataset.opRun||""}`.toLowerCase();if(t&&!d.includes(t))continue;let h=a.cloneNode(!0);jt.appendChild(h)}if(!jt.children.length){let a=document.createElement("div");a.style.cssText="grid-column:1/-1;font-size:0.74rem;color:#94a3b8;text-align:center;padding:8px;",a.textContent="No matching tools found.",jt.appendChild(a)}}function po(t){!ka||!co||(ka.classList.toggle("open",!!t),co.classList.toggle("open",!!t),co.setAttribute("aria-expanded",t?"true":"false"),co.textContent=t?"\u25A6 All \u25B4":"\u25A6 All \u25BE",t&&($a(),setTimeout(()=>Ca?.focus(),40)))}function Ts(t){let a=(t.target instanceof Element?t.target:t.target?.parentElement)?.closest(".gcb-op-pill");!a||!D||(po(!1),a.dataset.opRun?(D.value=a.dataset.opRun,Ve()):a.dataset.opFill&&(D.value=a.dataset.opFill,D.focus(),wo()))}De&&(De.addEventListener("click",Ts),De.addEventListener("scroll",lo,{passive:!0}),De.addEventListener("wheel",t=>{Math.abs(t.deltaY)>Math.abs(t.deltaX)&&(t.preventDefault(),De.scrollLeft+=t.deltaY)},{passive:!1}),typeof ResizeObserver<"u"&&new ResizeObserver(lo).observe(De),setTimeout(lo,120)),jt?.addEventListener("click",Ts),va?.addEventListener("click",()=>{De?.scrollBy({left:-Math.max(160,(De?.clientWidth||300)*.65),behavior:"smooth"})}),wa?.addEventListener("click",()=>{De?.scrollBy({left:Math.max(160,(De?.clientWidth||300)*.65),behavior:"smooth"})}),co?.addEventListener("click",()=>po(!ka?.classList.contains("open"))),In?.addEventListener("click",()=>po(!1)),Ca?.addEventListener("input",$a),$s?.addEventListener("click",t=>{let a=(t.target instanceof Element?t.target:t.target?.parentElement)?.closest("[data-ops-cat]");a&&(Sa=a.dataset.opsCat||"all",$s.querySelectorAll("[data-ops-cat]").forEach(i=>i.classList.toggle("active",i===a)),$a())}),D&&(D.addEventListener("keypress",t=>{t.key==="Enter"&&Ve()}),D.addEventListener("keydown",t=>{if(t.key==="Escape")R?.classList.add("minimized");else if(t.key==="ArrowUp"&&!D.value&&(!Ye||!Ye.classList.contains("open"))){let e=Array.from(Se()?.querySelectorAll(".gcb-msg.user")||[]),a=e[e.length-1];a&&(D.value=a.textContent.trim())}}),D.addEventListener("input",()=>{let t=D.value.length,e=Math.ceil(t/4);Ba&&(Ba.textContent=`${t} chars \u2022 ~${e} tokens`)})),Ga&&Ga.addEventListener("click",ln),Wa&&Wa.addEventListener("click",Xe),Ka&&Ka.addEventListener("click",pn),Ha&&So&&(Ha.addEventListener("click",()=>So.click()),So.addEventListener("change",async t=>{let e=t.target.files?.[0];if(!e)return;let a=await e.text(),i="doc_"+Date.now(),d=N(a,i,e.name);$.push({id:i,name:e.name,size:e.size,timestamp:Date.now(),chunks:d}),await Y(),So.value="",Pt(),X(`\u2713 Added "${e.name}" (${d.length} chunks) to Vault!`)})),Va&&oa&&Va.addEventListener("click",async()=>{let t=oa.value.trim();if(!t)return;let e="Daily Note "+new Date().toLocaleDateString()+" "+new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),a="doc_"+Date.now(),i=N(t,a,e);$.push({id:a,name:e,size:t.length,timestamp:Date.now(),chunks:i}),await Y(),oa.value="",Pt(),X(`\u2713 Added note (${i.length} chunks) to Vault!`)}),It&&It.addEventListener("click",()=>{r.webSearch=!r.webSearch,ae(),ms(),X(`\u{1F310} Agentic Web Search: ${r.webSearch?"ENABLED":"OFF"}`)}),Zt&&Zt.addEventListener("click",()=>{r.autoRag=r.autoRag===!1,ae(),da(),X(`\u{1F4C1} Auto-RAG retrieval: ${r.autoRag?"ENABLED":"OFF"}`)}),za&&za.addEventListener("click",Io),ts&&ts.addEventListener("click",gn),os&&os.addEventListener("click",Xe),Na&&Na.addEventListener("click",un),as&&as.addEventListener("click",()=>{Ro(),xt(),Xe()}),ss&&ss.addEventListener("click",mn),ns&&ns.addEventListener("click",yn),is&&is.addEventListener("click",Xe),rs&&rs.addEventListener("click",Xe),Za&&Za.addEventListener("click",fn),es&&es.addEventListener("click",Xe),To?.addEventListener("click",async t=>{let e=t.target instanceof Element?t.target:null;if(!e)return;if(e.closest("#gcbTestConnectBtn")){let h=e.closest("#gcbTestConnectBtn"),p=g("gcbTestConnectResult"),c=Dt.value,b="",v="",B=Rt.value;c==="gemini"?b=aa.value.trim():c==="groq"?b=sa.value.trim():c==="openai"?b=na.value.trim():c==="copilot"?(b=(g("gcbCopilotKey")?.value||"").trim(),v=(g("gcbCopilotEndpoint")?.value||"").trim()||St):c==="ollama"?v=(g("gcbOllamaEndpoint")?.value||"").trim()||"http://localhost:11434":c==="custom"&&(v=(g("gcbCustomEndpointUrl")?.value||"").trim(),B=(g("gcbCustomEndpointModel")?.value||"").trim()||"gpt-4o-mini",b=(g("gcbCustomEndpointKey")?.value||"").trim()),c!=="custom"&&B==="custom"&&(B=(g("gcbCustomModelInput")?.value||"").trim()),B=B||Wt[c]?.[0]?.id||"gpt-4o-mini";let q=(k,U)=>{p&&(p.style.display="block",p.style.color=k===null?"#94a3b8":k?"#34d399":"#f87171",p.style.borderColor=k===null?"rgba(148,163,184,0.3)":k?"rgba(16,185,129,0.45)":"rgba(239,68,68,0.45)",p.textContent=U)};if(c==="custom"&&!v){q(!1,"\u274C Enter Custom AI Endpoint URL first.");return}if(c!=="ollama"&&c!=="custom"&&!b){q(!1,`\u274C Enter ${c.toUpperCase()} API key first.`);return}let z=h.textContent;h.disabled=!0,h.textContent="\u23F3 Testing\u2026",q(null,`\u23F3 Testing ${c.toUpperCase()} (${B})\u2026`);let S=Date.now();try{let k=await F({action:"aiCompletion",provider:c,apiKey:b,model:B,endpointUrl:v,messages:[{role:"user",content:"Reply with OK"}],temperature:0,webSearch:!1}),U=Date.now()-S;if(k?.ok){let V=String(k.reply||"OK").trim().replace(/\s+/g," ").slice(0,60);q(!0,`\u2705 Connected (${U}ms) \xB7 ${c.toUpperCase()} \xB7 ${B} \xB7 "${V}"`)}else{let V=v?` [${v}]`:` [${c.toUpperCase()}]`;q(!1,`\u274C Failed (${U}ms)${V}: ${k?.error||"No response"}`)}}catch(k){q(!1,`\u274C Error: ${k?.message||String(k)}`)}finally{h.disabled=!1,h.textContent=z}return}let a=e.closest("[data-clear-key]");if(a){let h=a.getAttribute("data-clear-key"),p={gemini:"gcbGeminiKey",groq:"gcbGroqKey",openai:"gcbOpenAIKey",copilot:"gcbCopilotKey",custom:"gcbCustomEndpointKey"},c={gemini:"gcbGeminiStatus",groq:"gcbGroqStatus",openai:"gcbOpenAIStatus",copilot:"gcbCopilotStatus",custom:"gcbCustomStatus"},b=g(p[h]);b&&(b.value=""),r.keys&&h in r.keys&&(r.keys[h]="");let v=g(c[h]);v&&(v.textContent="Key deleted"),await ae(),X(`\u{1F5D1}\uFE0F Deleted saved ${h.toUpperCase()} key`);return}if(e.closest("#gcbSaveCustomProfileBtn")){let h=(g("gcbCustomEndpointName")?.value||"").trim(),p=(g("gcbCustomEndpointUrl")?.value||"").trim(),c=(g("gcbCustomEndpointModel")?.value||"").trim(),b=(g("gcbCustomEndpointKey")?.value||"").trim();if(!p){X("\u26A0\uFE0F Enter Custom AI Endpoint URL first");return}if(!c){X("\u26A0\uFE0F Enter Model Name / ID first");return}Array.isArray(r.customEndpoints)||(r.customEndpoints=[]);let v=`ce_${Date.now()}`;r.customEndpoints.unshift({id:v,name:h||c,url:p,model:c,key:b}),r.endpoints||(r.endpoints={}),r.endpoints.custom=p,r.models.custom=c,r.keys.custom=b,await ae(),oo(),X("\u{1F4BE} Saved Custom AI Endpoint profile");return}let i=e.closest("[data-use-custom]");if(i){let h=i.getAttribute("data-use-custom"),p=(r.customEndpoints||[]).find(c=>c.id===h);p&&(g("gcbCustomEndpointName")&&(g("gcbCustomEndpointName").value=p.name||""),g("gcbCustomEndpointUrl")&&(g("gcbCustomEndpointUrl").value=p.url||""),g("gcbCustomEndpointModel")&&(g("gcbCustomEndpointModel").value=p.model||""),g("gcbCustomEndpointKey")&&(g("gcbCustomEndpointKey").value=p.key||""),r.endpoints||(r.endpoints={}),r.endpoints.custom=p.url||"",r.models.custom=p.model||"gpt-4o-mini",r.keys.custom=p.key||"",r.activeProvider="custom",Dt.value="custom",await ae(),Do(),oo(),X(`\u2713 Activated ${p.name||p.model}`));return}let d=e.closest("[data-del-custom]");if(d){let h=d.getAttribute("data-del-custom");r.customEndpoints=(r.customEndpoints||[]).filter(p=>p.id!==h),await ae(),oo(),X("\u{1F5D1}\uFE0F Deleted Custom Endpoint profile")}}),Oa&&Oa.addEventListener("click",An),me.querySelectorAll(".gcb-mem-filter-btn").forEach(t=>{t.addEventListener("click",()=>Po(t.dataset.mode))}),me.querySelectorAll(".gcb-usage-range-btn").forEach(t=>{t.addEventListener("click",()=>hs(t.dataset.range))});function As(){if(ue&&ge){ge.innerHTML="",ao("assistant","\u{1F916} **Automation Operator Mode** *(Cleared \xB7 Per-tab isolated \xB7 0 tokens for local actions)*","op_welcome"),X("Operator chat cleared");return}let t=zt();t.messages=[],re(),xt(),X("Active conversation cleared")}Pa&&Pa.addEventListener("click",As),Qa&&Qa.addEventListener("click",()=>ft.classList.remove("open")),ft&&ft.addEventListener("click",t=>{t.target===ft&&ft.classList.remove("open")});async function wt(t,e){if(!t)return!1;try{if(navigator.clipboard?.writeText)return await navigator.clipboard.writeText(t),e&&X(e),!0}catch{}try{let a=document.createElement("textarea");a.value=t,a.style.cssText="position:fixed;left:-9999px;top:-9999px;opacity:0",document.body.appendChild(a),a.select();let i=document.execCommand("copy");return a.remove(),i&&e&&X(e),i}catch{return X("\u26A0\uFE0F Could not access clipboard on this page"),!1}}let Es=t=>{let e=t.target instanceof Element?t.target:t.target?.parentElement;if(!e)return;let a=e.closest(".gcb-msg-act-btn.del");if(a){let k=a.closest(".gcb-msg")?.getAttribute("data-msg-id");k&&vn(k);return}let i=e.closest('[data-act="copy-msg"]');if(i){let S=i.closest(".gcb-msg-content-wrap")?.querySelector(".gcb-bubble"),k=S?.innerText||S?.textContent||"";k.trim()&&wt(k,"\u2713 Copied message to clipboard!");return}let d=e.closest('[data-act="speak-msg"]');if(d){let S=d.closest(".gcb-msg-content-wrap")?.querySelector(".gcb-bubble"),k=S?.innerText||S?.textContent||"";k.trim()&&rn(k);return}let h=e.closest(".gcb-code-copy");if(h){let S=h.parentElement?.nextElementSibling?.innerText||h.parentElement?.nextElementSibling?.textContent||"";S&&wt(S,"\u2713 Code copied to clipboard!").then(k=>{k&&(h.textContent="\u2713 Copied!",setTimeout(()=>{h.textContent="\u{1F4CB} Copy"},1500))});return}let p=e.closest('[data-act="copy-csv"]');if(p){let k=p.closest(".gcb-table-card")?.querySelector("table");if(k){let V=Array.from(k.querySelectorAll("tr")).map(oe=>Array.from(oe.querySelectorAll("th, td")).map(te=>`"${(te.innerText||te.textContent||"").replace(/"/g,'""')}"`).join(",")).join(`
`);wt(V,"\u2713 Table copied as CSV!")}return}let c=e.closest('[data-act="copy-md"]');if(c){let S=c.closest(".gcb-table-card"),k=decodeURIComponent(S?.dataset?.tableRaw||"");k&&wt(k,"\u2713 Table copied as Markdown!");return}let b=e.closest(".gcb-diagram-tab");if(b){let S=b.closest(".gcb-diagram-card"),k=b.dataset.tab;if(k==="visual")S.querySelector(".gcb-diagram-visual").style.display="flex",S.querySelector(".gcb-diagram-source").style.display="none",S.querySelectorAll(".gcb-diagram-tab").forEach(U=>U.classList.toggle("active",U===b));else if(k==="source")S.querySelector(".gcb-diagram-visual").style.display="none",S.querySelector(".gcb-diagram-source").style.display="block",S.querySelectorAll(".gcb-diagram-tab").forEach(U=>U.classList.toggle("active",U===b));else if(b.dataset.act==="copy-diagram"){let U=S.querySelector(".gcb-diagram-source code")?.innerText||S.querySelector(".gcb-diagram-source code")?.textContent||"";U&&wt(U,"\u2713 Diagram code copied!")}return}let v=e.closest(".gcb-rendered-img")||e.closest('[data-act="zoom-img"]')?.closest(".gcb-image-card")?.querySelector(".gcb-rendered-img");if(v&&ft&&Ya){Ya.src=v.src,ft.classList.add("open");return}let B=e.closest('[data-act="download-img"]');if(B){let k=B.closest(".gcb-image-card")?.querySelector(".gcb-rendered-img");if(k?.src){let U=k.src,V=`AI_Generated_Image_${Date.now()}.png`;if(/^(data:|blob:)/i.test(U)){let oe=document.createElement("a");oe.href=U,oe.download=V,oe.click(),X("\u{1F4BE} Image download started")}else X("\u23F3 Downloading image\u2026"),fetch(U).then(oe=>{if(!oe.ok)throw new Error(`HTTP ${oe.status}`);return oe.blob()}).then(oe=>{let te=URL.createObjectURL(oe),ne=document.createElement("a");ne.href=te,ne.download=V,ne.click(),setTimeout(()=>URL.revokeObjectURL(te),5e3),X("\u{1F4BE} Image downloaded")}).catch(()=>{window.open(U,"_blank","noopener"),X("\u{1F517} Opened image in new tab")})}return}let q=e.closest('[data-act="download-svg"], [data-act="download-svg-raw"]');if(q){let k=q.closest(".gcb-svg-card, .gcb-image-card")?.querySelector("svg");if(k){let U=new XMLSerializer().serializeToString(k),V=new Blob([U],{type:"image/svg+xml;charset=utf-8"}),oe=URL.createObjectURL(V),te=document.createElement("a");te.href=oe,te.download=`AI_Vector_Graphic_${Date.now()}.svg`,te.click(),URL.revokeObjectURL(oe),X("\u{1F4BE} SVG download started")}return}let z=e.closest('[data-act="copy-svg"]');if(z){let k=z.closest(".gcb-svg-card")?.querySelector("svg");if(k){let U=new XMLSerializer().serializeToString(k);wt(U,"\u2713 SVG code copied!")}return}};le?.addEventListener("click",Es),ge?.addEventListener("click",Es),chrome.runtime.onMessage.addListener(t=>{t.action==="openAiContext"&&t.prompt&&(R.classList.add("open"),R.classList.remove("minimized"),D.value=t.prompt,Ve())}),$e().then(()=>{if(gs(r.theme||"cyber-cyan"),Do(),ws(),ms(),da(),Cs(),xt(),At&&(At.style.display="none"),R&&R.classList.add("open"),Zo&&(Zo.style.display=je?"none":"flex",Zo.onclick=async()=>{let e=R?.getBoundingClientRect();await F({action:"openChatPopout",tabId:Z(),width:e?Math.round(e.width):500,height:e?Math.round(e.height):760}),R?.classList.add("minimized")}),je&&R)R.classList.add("standalone"),R.classList.remove("minimized","docked"),Et&&(Et.style.display="none"),xo&&(xo.style.display="none"),yo&&(yo.style.display="none"),nt&&(nt.textContent="\u21A9",nt.title="Undock to Extension Page",nt.setAttribute("aria-label","Undock to Extension Page"));else if(T&&R)R.classList.add("open","docked"),R.classList.remove("minimized"),Et?.classList.add("active"),window.__tdmInjectedTabId&&(Ke=window.__tdmInjectedTabId),nt&&(nt.textContent="\u21A9",nt.title="Undock back to Extension Page",nt.setAttribute("aria-label","Undock back to Extension Page")),window.addEventListener("tdm:open-chatbot",()=>{R.classList.add("open"),R.classList.remove("minimized")});else try{localStorage.getItem("__tdm_agent_docked")==="1"&&R&&(R.classList.add("docked"),Et?.classList.add("active"))}catch{}let t=je||T?"open":"minimized";if(!je&&!T)try{t=localStorage.getItem("__tdm_agent_panel")||"minimized"}catch{}R&&t==="minimized"&&R.classList.add("minimized"),R&&t==="closed"&&R.classList.remove("open");try{let e=new URLSearchParams(window.location.search),a=Number(e.get("tabId"));Number.isFinite(a)&&a>0&&(Ke=a);let i=e.get("prompt");i&&D&&(R&&(R.classList.add("open"),R.classList.remove("minimized")),D.value=i,Ve())}catch{}if(R&&!T&&!je){let e=()=>{try{localStorage.setItem("__tdm_agent_panel",R.classList.contains("open")?R.classList.contains("minimized")?"minimized":"open":"closed")}catch{}};new MutationObserver(e).observe(R,{attributes:!0,attributeFilter:["class"]})}})})();})();
