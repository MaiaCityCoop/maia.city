const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./BdWk_0YK.js","./CS89Zpfw.js","./BBuVSJg4.js","./DF6cQgUo.js","./DXC4xtBx.js","./BLXQ4ufn.js","./DK5JDtBT.js","./186aBU4u.js","./DDKjRl7O.js","./BEgaXznR.js","./D_lzQuKz.js","./BIrI1D0D.js","./B3h2X_Nj.js","./DeR7wJVn.js","./B07A6rjk.js","./BeB-wuoI.js","./QDO6eBvU.js","./CiY4sv7S.js","./ChfsTlsx.js","./DIAsGSzT.js","./CUx_NUg_.js","./CKOwggFo.js","./_volC2w7.js","./CFxOkBke.js","./BU6AbeXP.js","./CmXZ7rlb.js","./au5WWz26.js","./DPnfV4ks.js","./CsNmFrDP.js","./BB88FPee.js","./CZRdNNRF.js","./eMWYBtuM.js","./DrqdGbOZ.js","./DZ316Kt_.js","./B170L63e.js","./57TIdlov.js","./DonvavcR.js","./DfNHsvJd.js","./Cw2kla30.js","./B-BLEP_z.js","./Czy4VMs6.js","./Bqij6hH1.js","./yuvkkbru.js","./BlEGNi-u.js","./MYd4kRDd.js","./G5_0cXRc.js","./DDWBM1bs.js","./BYYeYiAU.js","./DLbZv4eD.js","./Dc2xN6ps.js","./CRjcohGS.js","./D03F8Z_W.js","./Ck_E6Jty.js","./Dr5EluT5.js","./BDoKHdNx.js","./Cp-fpqdA.js","./CLkZZdMV.js","./cSB_Pz4U.js","./CotV7Tj1.js","./Dja2TD6h.js","./CHQw-z1R.js","./DLg8mRVg.js","./DeNm2sX7.js","./DWwEQDJI.js","./DfEwpg7A.js"])))=>i.map(i=>d[i]);
import{r as e}from"./Db2kROgP.js";import"./DF6cQgUo.js";import{t}from"./B170L63e.js";var n=`above`,r=`newest`;function i(e,t,i){let{tile:a=``,season:o}=i;for(let i of e.toReversed())for(let e=a.length;e>=0;e--){let s=a.slice(0,e)||`all`;for(let e of[`${s}:${o}/${t}`,`${s}/${t}`]){let t=i[e];if(t&&t!==n)return t===r?null:t}}return null}var a=e=>e.toLowerCase().replaceAll(`ß`,`ss`).normalize(`NFD`).replace(/\p{M}/gu,``).replace(/([aou])e/g,`$1`),o=e=>e.toLowerCase().replace(/[äöüß]/g,e=>({ä:`ae`,ö:`oe`,ü:`ue`})[e]??`ss`).normalize(`NFD`).replace(/\p{M}/gu,``).replace(/[^\p{L}\p{N}]+/gu,`-`).replace(/^-|-$/g,``);function s(e){return(e.length>3?e.replace(/(?<=s)es$|(?<![su])s$/,``):e).replace(/^(.{4,}?)(ern|en|er|es|em|e)$/,`$1`)}var c=e=>a(e).replace(/(?<=\p{L})-(?=\p{L})/gu,``).match(/[\p{L}\p{N}]+/gu)??[],l=new Set(c(`a an the of in on at to for with and or some something any that which is are all my me show find
		 der die das den dem des ein eine einen einem einer und oder mit im am an auf fur von zu zum zur
		 etwas was alle alles ist sind mir zeig zeige suche wo where`)),u=e=>{let t=e.filter(e=>!l.has(e));return t.length?t:e},d=`
tree Baum Bäume
lime linden Linde Lindenbaum Tilia
maple Ahorn Acer
plane Platane sycamore Platanus
chestnut Kastanie Rosskastanie horsechestnut Aesculus
robinia Robinie Akazie locust
hornbeam Hainbuche Weißbuche Carpinus
poplar Pappel Populus
spruce Fichte Tanne fir conifer Nadelbaum Picea
birch Birke Betula
cherry Kirsche Kirschbaum Prunus
pine Kiefer Föhre
bush shrub Busch Strauch Sträucher Gebüsch
clipped topiary geschnitten Formschnitt hedge Hecke
meadow Wiese
lawn Rasen
grass Gras
flower Blume Blüte blossom bloom
leaf leaves Laub Blatt Blätter foliage
bark Rinde Borke
tram Straßenbahn Trambahn streetcar lightrail trolley
bus Buses Busse Omnibus Linienbus
car Auto Pkw Wagen automobile Autos
compact Kleinwagen Kompaktwagen hatchback
estate Kombi stationwagon
suv Geländewagen
saloon Limousine sedan
van Transporter Lieferwagen Kastenwagen
bicycle bike cycle bicycles Fahrrad Rad Radl Velo cyclist Radfahrer
cargo Lastenrad cargobike
rickshaw Rikscha
carriage coach wagon Waggon Wagen
motorcycle Motorrad motorbike
underground subway metro UBahn tube
suburban SBahn
train Zug Züge Bahn railway
boat Boot Kahn Boote
rowing rowboat rowingboat Ruderboot rudern row oar Ruder
pedalo Tretboot pedalboat pedal treten
jetty pier Steg Anleger mooring Bootsverleih boathire
goose geese Gans Gänse Graugans greylag
duck Ente Stockente mallard
swan Schwan Höckerschwan
coot Blässhuhn
pigeon Taube
bird Vogel Vögel
animal Tier
dog Hund
lake See Teich pond Weiher
river Fluss Isar
stream Bach Eisbach brook
wave Welle surf surfing surfen
water Wasser
bridge Brücke
island Insel
beergarden Biergarten
snow Schnee verschneit snowy
ice Eis frozen
rain Regen rainy wet nass
sun Sonne sunny sunlight
cloud Wolke Wolken cloudy
fog Nebel mist haze Dunst
storm Gewitter Sturm thunder lightning Blitz
sky Himmel
weather Wetter
star Stern Sterne
mountain Berg Alpen Alps
winter
summer Sommer
spring Frühling Frühjahr
autumn fall Herbst
night Nacht dark dunkel
evening dusk Abend Dämmerung twilight sunset
morning Morgen dawn sunrise
light Licht
lamp Lampe Laterne streetlamp streetlight lantern Straßenlaterne Leuchte
candelabra Kandelaber
bench Sitzbank Parkbank Bank
bin wastebasket Abfalleimer Mülleimer Papierkorb trashcan
bollard Poller
postbox mailbox Briefkasten
column Litfaßsäule pillar Säule
shelter busshelter Wartehäuschen
stop Haltestelle busstop tramstop
signal trafficlight Ampel
table Tisch
chair Stuhl
parasol Sonnenschirm
umbrella Regenschirm Schirm
counter stall Marktstand Theke booth
tub planter Blumenkübel Kübel
lid manhole Gullydeckel Kanaldeckel
sign Schild
house building Haus Gebäude
facade Fassade
window Fenster
door Tür
roof Dach
shop store Laden Geschäft
wall Wand Mauer
brick Ziegel Backstein Klinker
plaster Putz render
stucco Stuck
tiles rooftile Dachziegel
copper Kupfer verdigris Grünspan
church Kirche
cathedral Dom
tower Turm
gate Tor Stadttor
townhall cityhall Rathaus
theatre theater opera Oper
palace Schloss Residenz
monument Denkmal statue memorial
maypole Maibaum
fountain Brunnen
market Markt
square Platz
street Straße road
park Garten garden
ground Boden floor
setts cobbles cobblestone Kopfsteinpflaster Pflaster paving
slabs Platten Gehwegplatten pavement sidewalk Gehweg
asphalt tarmac Teer
gravel Kies
sandstone Sandstein
limestone Kalkstein Muschelkalk
granite Granit
marble Marmor
stone Stein
wood timber Holz
oak Eiche
parquet Parkett
velvet Samt
glass Glas
people person Menschen Mensch Leute crowd pedestrian Fußgänger passerby
child Kind Kinder kid
pram stroller Kinderwagen
wheelchair Rollstuhl
clothes Kleidung Kleider clothing
walk walking gehen laufen
room interior inside Innenraum Raum Räume innen
beerhall Wirtshaus Brauhaus
station Bahnhof UBahnhof
stairs Treppe escalator Rolltreppe
film episode movie Folge Episode
camera shot Kamera Einstellung
material surface Oberfläche texture Werkstoff
shader
red Rot rote roter rotes
blue Blau blaue blauer
green Grün grüne grüner
yellow Gelb gelbe gelber
orange
brown Braun braune
white Weiß weiße weisser
black Schwarz schwarze
grey gray Grau graue
pink Rosa
purple violet Violett Lila
broken Kaputt defekt faulty fehlerhaft
waiting wartet unfinished unfertig
kept behalten archive Archiv old alt alte
today heute newest neueste current
`,f=`
vehicle Fahrzeug Verkehr traffic transport: tram bus car compact estate suv saloon van bicycle cargo motorcycle train underground suburban boat
animal Tier: bird dog goose duck swan coot pigeon
bird Vogel: goose duck swan coot pigeon
car: compact estate suv saloon van
train: underground suburban
boat: rowing pedalo
bicycle: cargo rickshaw
lamp: mast candelabra cluster hung
signal: signalarm
stop: shelter signh
station: signu signs
snow: winter
umbrella: rain
plant Pflanze: tree bush flower grass meadow lawn clipped
tree: lime maple plane chestnut robinia hornbeam poplar spruce birch cherry pine
furniture Möbel: bench bin bollard postbox column shelter table chair parasol tub
light: lamp candelabra sun
paving: setts slabs asphalt gravel
beergarden: chestnut
`,p=e=>e.trim().split(`
`),m=e=>c(e).map(s),h=new Map;for(let e of p(d)){let t=m(e);for(let e of t)h.set(e,new Set([...h.get(e)??[],...t.filter(t=>t!==e)]))}var g=new Map;for(let e of p(f)){let[t,n]=e.split(`:`),r=m(t).flatMap(e=>[e,...h.get(e)??[]]),i=m(n).flatMap(e=>[e,...h.get(e)??[]]);for(let e of r)g.set(e,new Set([...g.get(e)??[],...i]))}var _=new Set,v=e=>h.get(e)??_,y=e=>g.get(e)??_,b=[...new Set([...h.keys(),...g.keys()])];function x(e){let t=c(e),n=t.slice(1).flatMap((e,n)=>{let r=s(t[n]+e);return h.has(r)?[r]:[]});return[...t.map(s),...n]}var S=new Set(x(`red orange yellow green blue violet pink brown beige white grey black dark light bright
		 spring summer autumn winter small large tall short long old new wide`)),C=e=>S.has(e)||[...v(e)].some(e=>S.has(e));function w(e,t,n){if(Math.abs(e.length-t.length)>n)return n+1;let[r,i]=[Array(t.length+1),Array(t.length+1)];for(let e=0;e<=t.length;e++)i[e]=e;for(let a=1;a<=e.length;a++){let o=[a],s=a;for(let n=1;n<=t.length;n++){let c=e[a-1]===t[n-1]?0:1,l=Math.min(i[n-1]+c,i[n]+1,o[n-1]+1);a>1&&n>1&&e[a-1]===t[n-2]&&e[a-2]===t[n-1]&&(l=Math.min(l,r[n-2]+1)),o.push(l),s=Math.min(s,l)}if(s>n)return n+1;[r,i]=[i,o]}return i[t.length]}function T(e){let t=e.replace(/([a-z\d])([A-Z])/g,`$1 $2`).replace(/([a-z]{3})(\d)/g,`$1 $2`).replace(/[-_./]+/g,` `).trim();return t.charAt(0).toUpperCase()+t.slice(1).replace(/ ([A-Z])(?=[a-z])/g,e=>e.toLowerCase())}function E(e){let t=typeof e==`string`&&/^#[\da-f]{6}$/i.test(e)?Number.parseInt(e.slice(1),16):typeof e==`number`&&Number.isInteger(e)&&e>=0&&e<=0xffffff?e:null;return t===null?null:[t>>16,t>>8&255,t&255]}var D=[[14,`red`],[36,`orange`],[68,`yellow`],[165,`green`],[255,`blue`],[300,`purple`],[338,`pink`],[360,`red`]];function O([e,t,n]){let[r,i]=[Math.max(e,t,n),Math.min(e,t,n)],a=r?(r-i)/r:0;if(r<38)return`black`;if(a<.13)return i>205?`white`:`grey`;let o=r-i,s=(r===e?((t-n)/o+6)%6:r===t?(n-e)/o+2:(e-t)/o+4)*60;return s>8&&s<48&&(r<175||a<.45)?a<.3?`beige`:`brown`:D.find(([e])=>s<e)[1]}var k=[`spring`,`summer`,`autumn`,`winter`],A={"weather.clouds.field":`Clouds`,ubahn:`Underground line`,sbahn:`Suburban line`,"u-head":`Underground train, front carriage`,"u-middle":`Underground train, middle carriage`,"s-head":`Suburban train, front carriage`,"s-middle":`Suburban train, middle carriage`,mast:`Street lamp on a mast`,candelabra:`Old street lamp with arms`,cluster:`Street lamp with globes`,hung:`Street lamp over the road`,wire:`Wire that holds a street lamp`,bin:`Litter bin`,lid:`Manhole cover`,info:`Information pillar`,column:`Advertising column`,signU:`Sign of the underground`,signS:`Sign of the suburban trains`,signH:`Sign of a stop`,shelter:`Shelter at a stop`,signal:`Traffic light`,signalArm:`Traffic light on an arm`,hoop:`Bicycle stand`,beerset:`Beer table with benches`,counter:`Market stall`,tub:`Planter`,suv:`SUV`},j={map:`All of the ground`,blocks:`All houses, plain`,trees:`All trees`,facades:`All houses with their faces`,weather:`All of the weather`,traffic:`All of the traffic`,people:`All people`,light:`Sun and sky`,picture:`The last touch on the picture`},M=/^(?:species|kinds?|furniture|fields?|looks?|surface|clothes|sounds?)?$/;function N(e,t){if(e===``&&Object.hasOwn(j,t))return j[t];for(let n of[`${e}.${t}`,t])if(Object.hasOwn(A,n))return A[n];let n=e?.split(`.`).at(-1)?.replace(/^year$/,`grass`)??``,[r,i]=[s(t.toLowerCase()),s(n)];return/^\p{Lu}/u.test(t)?t:M.test(n)||r===i||v(i).has(r)?T(t):`${T(t)} ${T(n).toLowerCase()}`}var P=e=>Math.round(255*(e<=.0031308?e*12.92:1.055*e**(1/2.4)-.055)),ee=e=>Array.isArray(e)&&e.length===3&&e.every(e=>typeof e==`number`&&e>=0&&e<=1);function te(e){let t=new Map,n=e=>{if(!e)return;let n=O(e);t.set(n,(t.get(n)??0)+1)},r=(e,t,i)=>{if(typeof e==`string`)n(E(e));else if(typeof e==`number`)/colou?r|hex|paint|tint/i.test(t)&&e>255&&n(E(e));else if(/colou?r|mortar/i.test(t)&&ee(e))n(e.map(P));else if(i<4&&e&&typeof e==`object`)for(let[n,a]of Object.entries(e))r(a,Array.isArray(e)?t:n,i+1)};return r(e,``,0),[...t].sort((e,t)=>t[1]-e[1]).map(([e])=>e)}function ne(e,t,n){let[r=``,i=``]=e.replace(/\.json$/,``).split(`/`),a=i.replace(/-[\da-f]{12}$/,``),o=t.before,s=r.lastIndexOf(`.`),c=n?.name??N(r.slice(0,Math.max(s,0)),r.slice(s+1));return{id:`${r}@${i}`,family:n?.family??r.split(`.`)[0],name:`${c}, ${T(a).toLowerCase()}`,says:t.says,tags:[...new Set([...n?.tags??[],...te(t.thing),a])],seasons:n?.seasons??[...k],places:[],by:t.by,licence:t.licence,rests:t.rests,at:t.at,state:t.broke?`broken`:`kept`,...t.broke&&{broke:t.broke},slot:r,plug:i,...o&&{before:[o].flat()},...s>0&&{thing:t.thing},from:[s>0?`plugs/kept/${r}/${i}.json`:`versions/${r}/${i}`]}}function re(e,t={},n=[],r={}){let a=new Map(e.map(e=>[e.id,e]));for(let[e,n]of Object.entries(t)){let[t=``]=e.split(`/`),r=ne(e,n,a.get(t)),i=a.get(r.id);a.set(r.id,i?.cost?{...r,cost:i.cost}:r)}return[...a.values()].map(e=>{if(!e.slot||!n.length)return e;let t=i(n,e.slot,r);return e.plug?t===e.plug?{...e,state:`runs`}:e:t&&e.state===`runs`?{...e,state:`kept`}:e})}var ie=e=>e.split(`
`).filter(Boolean).map(e=>JSON.parse(e));function ae(e){let[t=`{"files":[]}`,...n]=e.split(`
`).filter(Boolean),r=n.map(e=>JSON.parse(e));return{...JSON.parse(t),areas:Object.fromEntries(r.map(e=>[e.area,e.steps]))}}function oe({sheet:e},t){let n=e?.files.indexOf(t)??-1;return!e||n<0?null:[n%e.across*e.wide,Math.floor(n/e.across)*e.high]}function F(e){let[t=``,n=``]=e.split(`/`);return(t===`engine`?n:t).replace(/\.\w+$/,``)}var I=e=>e.slice(11,16),L=(e,t,n=`${t}s`)=>`${e.toLocaleString(`en-US`)} ${e===1?t:n}`;function R(e,t){let{made:n=[],gone:r=[],more:i,less:a,numbers:o=[],back:s}=e;if(s)return[`Back to what it was before.`];let c=e.files.length-n.length-r.length,l=[...n.length?[`${L(n.length,`new file`)}`]:[],...c?[`${L(c,`file`)} changed`]:[],...r.length?[`${L(r.length,`file`)} taken away`]:[]],u=[...n,...e.files.filter(e=>!n.includes(e))].slice(0,3).map(e=>t[e].split(`/`).at(-1).replace(/\.\w+$/,``)).join(`, `);return[`${l.join(`, `)}: ${u}${e.files.length>3?` and more`:``}`,`${L(i,`line`)} more, ${a.toLocaleString(`en-US`)} less`,...o]}function z(e,t){let n=e.from.filter(e=>e.startsWith(`engine/`)),r=n.length?n:e.from.filter(e=>e.startsWith(`film/`)),i=o(e.slot?e.slot.split(`.`).at(-1):e.id).replaceAll(`-`,``),a=F(r[0]??``),s=r.filter(e=>{let t=e.split(`/`).at(-1).replace(/^\d+-|\.\w+$/g,``);return F(e)===a&&t.length>3&&i.includes(t.replaceAll(`-`,``))}),c=new Set(s.map(e=>t.files.indexOf(e)).filter(e=>e>=0)),l=(t.areas[a]??[]).filter(({files:e})=>!c.size||e.some(e=>c.has(e))),u=t=>`${e.id}~${t.step}`;return l.map((e,n)=>({id:u(e),name:I(e.at),kind:`step`,at:e.at,by:e.by,says:e.says??`As it stood at ${I(e.at)}.`,...e.why&&{why:e.why},state:`kept`,before:n?[u(l[n-1])]:[],sure:!0,changes:[],words:R(e,t.files),...e.picture&&{picture:e.picture.file}}))}var B={name:10,tag:6,family:11,place:4,more:3,says:1.5},V={family:`family`,familie:`family`,by:`by`,maker:`by`,von:`by`,state:`state`,zustand:`state`,season:`season`,licence:`licence`,license:`licence`,lizenz:`licence`,place:`place`,ort:`place`,sort:`sort`},H=[`calls`,`triangles`,`mb`];function U(e){let t=typeof e==`string`?{text:e}:{...e},n=[];for(let e of(t.text??``).split(/\s+/)){let[,r=``,i=``]=e.match(/^(\p{L}+):(.+)$/u)??[],[,a=``,o=``]=e.match(/^(\p{L}+)<=?([\d.]+)$/u)??[];Object.hasOwn(V,r.toLowerCase())?Object.assign(t,{[V[r.toLowerCase()]]:i.replaceAll(`_`,` `)}):H.some(e=>e===a)&&Number.isFinite(Number(o))?t.most={...t.most,[a]:Number(o)}:n.push(e)}return t.text=n.join(` `).trim(),t}var W=(e,t)=>a(e).includes(a(t));function G(e,t){let{family:n,by:r,state:i,season:o,licence:s,place:c,most:l}=t;if(n&&a(e.family)!==a(n)||r&&!W(e.by,r)||i&&e.state!==i||o&&!e.seasons.includes(o)||s&&!W(e.licence,s)||c&&!e.places.some(e=>W(e.name,c)))return!1;if(!l)return!0;let{cost:u}=e;return!!u&&H.every(e=>u[e]<=(l[e]??1/0))}var K={name:(e,t)=>e.thing.name.localeCompare(t.thing.name),newest:(e,t)=>t.thing.at.localeCompare(e.thing.at),often:(e,t)=>(t.thing.often??-1)-(e.thing.often??-1),cost:(e,t)=>(e.thing.cost?.triangles??1/0)-(t.thing.cost?.triangles??1/0)},se=class{things;table=new Map;vocabulary;known;read=new Map;places;worth;score;best;constructor(e){this.things=e;let t=new Map,n=new Map,r=e=>{let t=n.get(e)??[...new Set(x(e))];return n.set(e,t),t};e.forEach((e,n)=>{t.clear();let i=(e,n)=>{for(let i of r(e))t.set(i,Math.max(t.get(i)??0,n))};i(e.says,B.says),i(e.broke??``,B.says),i(`${e.state} ${e.by} ${e.seasons.join(` `)}`,B.more);for(let t of e.id.split(/[.@]/))i(t,B.more);for(let t of e.places)i(t.name,B.place);i(e.family,B.family),i(e.tags.join(` `),B.tag),i(e.name,B.name);for(let[e,r]of t){let t=this.table.get(e);t?t.push(n,r):this.table.set(e,[n,r])}}),this.known=new Set([...this.table.keys(),...b]),this.vocabulary=[...this.known],this.places=new Map(e.map((e,t)=>[e,t])),this.worth=Float64Array.from(e,e=>e.family===`shaders`?.6:1),this.score=new Float64Array(e.length),this.best=new Float64Array(e.length)}reading(e){let t=this.read.get(e);if(t)return t;let n=new Map,r=(e,t)=>{this.table.has(e)&&t>(n.get(e)??0)&&n.set(e,t)},i=(e,t)=>{r(e,t);for(let n of v(e))r(n,t*.9);for(let n of y(e))r(n,t*.6)},a=s(e);i(a,1);let o={ways:n},c=n.size>0;for(let t of this.vocabulary)t.startsWith(e)&&t!==a?(e.length>1?i:r)(t,c?.45:.75):e.length>3&&t.includes(e)&&r(t,c?.3:.5);return!n.size&&a.length>3&&(o.as=this.forgive(a,1,i)??this.parts(e,i)??(a.length>7?this.forgive(a,2,i):void 0)),this.read.size>500&&this.read.clear(),this.read.set(e,o),o}parts(e,t){for(let n=e.length-3;n>3;n--){let[r,i]=[s(e.slice(0,n)),s(e.slice(n))];if(!this.known.has(i))continue;let a=this.known.has(r)?r:r.length>6&&this.forgive(r,2,()=>{});if(a)return t(i,.6),t(a,.7),`${a} ${i}`}}forgive(e,t,n){let r=[];for(let n of this.vocabulary)t>1&&n[0]!==e[0]||w(e,n,t)>t||r.push(n);let i=t=>Math.abs(t.length-e.length);r.sort((e,t)=>i(e)-i(t));for(let e of r)n(e,(t>1?.4:.6)*(i(e)>i(r[0])?.4:1));return r[0]}find(e){let t=U(e),n=t.text?u(c(t.text)):[],{things:r,score:i,best:a}=this,o=[];i.fill(0);let l=[],d=this.pairs(n),f=d.every(e=>C(s(e))),p=[];for(let e of d){let{ways:t,as:n}=this.reading(e);o.push({typed:e,...n&&{as:n},...!t.size&&{none:!0}});let c=l.length,u=0;for(let[e,n]of t){let t=this.table.get(e);for(let e=0;e<t.length;e+=2){let r=t[e];a[r]||u++,a[r]=Math.max(a[r],t[e+1]*n),l.push(r)}}let d=Math.log2(1+r.length/(u||1)),m=!f&&C(s(e))?.5:1;p.push(new Set(l.slice(c)));for(let e=c;e<l.length;e++){let t=l[e];i[t]+=a[t]*d*m*this.worth[t],a[t]=0}}let m=this.ranked(t,n.length?[...new Set(l)]:null,o);if(d.length<2)return m;let h=m.hits.map(e=>{let t=d.filter((t,n)=>!p[n].has(this.places.get(e.thing)));return t.length?{...e,lacks:t}:e});return{...m,hits:h}}pairs(e){let t=[];for(let n=0;n<e.length;n++){let r=n+1<e.length?e[n]+e[n+1]:``;r&&(this.table.has(s(r))||v(s(r)).size)?(t.push(r),n++):t.push(e[n])}return t}ranked(e,t,n){let{things:r,score:i}=this,a=[],o=0;if(t)for(let e of t)o=Math.max(o,i[e]);let s=n=>{let s=r[n];t&&i[n]<o*.25||G(s,e)&&a.push({thing:s,score:i[n]})};if(t)t.forEach(s);else for(let e=0;e<r.length;e++)s(e);let c=K[e.sort??`best`],l=(e,t)=>t.score-e.score||q(e.thing)-q(t.thing);return(c||t)&&a.sort((e,t)=>c?.(e,t)||l(e,t)),{hits:a.slice(0,e.limit??200),total:a.length,heard:n}}},ce=[`runs`,`kept`,`waiting`,`broken`],q=e=>ce.indexOf(e.state)+(e.plug?9:0),J=`own`,le=9,ue=e=>!!e?.own,Y=e=>e.slot??e.id.replace(/@.*$/,``),de=e=>e.match(/[^/]+\/[^/]+(?=\.json$)/)[0],X=e=>e.replace(/^.*\//,``),fe=({plug:e,at:t,says:n,broke:r,by:i})=>({name:e??J,at:t,says:n,by:i,...r&&{broke:r}});function Z(e){let t=new Map;for(let n of e){let e=Y(n);t.set(e,[...t.get(e)??[],n])}return[...t].map(([e,t])=>{let n=t.find(e=>!e.plug)??t.at(-1),r=t.find(e=>e.plug&&e.state===`runs`)??n,i=t.filter(e=>e!==r).sort((e,t)=>e.at<t.at?-1:1);return{id:e,name:n.name,family:T(n.family),says:n.says,words:t.flatMap(e=>e.tags).join(` `),versions:[...i,r].map(fe),slot:n.slot,seeded:!0,often:n.often??n.places.reduce((e,t)=>e+t.often,0),seen:!!n.slot?.includes(`.`),places:n.places.toSorted((e,t)=>t.often-e.often)}})}function Q(e){let t=new Map;for(let n of e)t.set(n.family,[...t.get(n.family)??[],n]);let n=[...t.values()].map(e=>e.sort((e,t)=>t.often-e.often)),r=e=>e.reduce((e,t)=>e+t.often,0);return n.sort((e,t)=>r(t)-r(e)).flatMap(e=>e.map((e,t)=>({thing:e,nth:t}))).sort((e,t)=>+t.thing.seen-e.thing.seen||e.nth-t.nth).map(({thing:e})=>e)}function $(e,t,n){let{sheet:r}=t;if(!r)return[];let{wide:i,high:a,across:o,files:s}=r,c=[o*i,Math.ceil(s.length/o)*a],l=new Set,u=z(e,t).flatMap(e=>{let r=e.picture&&!l.has(e.picture)&&oe(t,e.picture);if(!r)return[];l.add(e.picture);let o={sheet:n,x:r[0],y:r[1],wide:i,high:a,all:c};return[{name:e.name,at:e.at,says:e.says,print:o}]}),d=Math.min(u.length,le);return Array.from({length:d},(e,t)=>u[Math.round(t*(u.length-1)/Math.max(d-1,1))])}function pe(e){return e.flatMap(({name:e,own:t,about:n})=>Object.keys(t).map(t=>{let r=e?`${e}.${t}`:t;return{id:r,slot:r,family:n.family,name:N(e,t),says:``,tags:[n.from],seasons:[`spring`,`summer`,`autumn`,`winter`],places:[],by:`maia`,licence:``,rests:[],at:``,from:[],state:`runs`}}))}var me=class{parts;slots=new Map;kept;constructor(e){this.parts=e,this.kept=new Map(Object.entries(e.kept).map(([e,t])=>[de(e),t]))}file(e){let n=this.slots.get(e);return n||(n=Promise.all([this.parts.slots[e](),t(()=>import(`./BdWk_0YK.js`),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64]),import.meta.url)]).then(([e,{families:t}])=>t(Object.values(e).filter(ue))),this.slots.set(e,n)),n}async families(){let e=Object.keys(this.parts.slots).sort();return(await Promise.all(e.map(e=>this.file(e)))).flat()}async family(e,t){let n=new Set(t.map(X)),r=Object.keys(this.parts.slots).filter(e=>n.has(X(e)));for(let t of[()=>r.map(e=>this.file(e)),()=>[this.families()]])for(let n of(await Promise.all(t())).flat()){let t=n.name?e.slice(n.name.length+1):e;if(e===(n.name?`${n.name}.${t}`:t)&&Object.hasOwn(n.own,t))return[n,t]}throw Error(`nobody shows ${e} yet`)}async thing(t,[n,r],i){if(i===J)return n.own[r];let a=this.kept.get(`${t}/${i}`);if(!a)throw Error(`the version ${i} is not here`);return e(n,(await a()).default)}async facts(){let e=[...this.kept].map(async([e,t])=>[e,(await t()).default]);return Object.fromEntries(await Promise.all(e))}};async function he(e){let t=new me(e),[n,r]=await Promise.all([t.facts(),e.baked?.()]),i=re(r?ie(r):pe(await t.families()),n),a=Q(Z(i)),o=new Map(a.map(e=>[e.id,e])),s=new Map(i.filter(e=>!e.plug).map(e=>[Y(e),e])),c=e=>s.get(e.id)?.from??[],l;return{things:a,print:e.print,find(e,t){if(!e.trim())return a.filter(e=>!t||e.family===t);l??=new se(i);let{hits:n}=l.find({text:e,limit:i.length});return[...new Set(n.map(e=>o.get(Y(e.thing))))].sort((e,t)=>+t.seen-e.seen).filter(e=>!t||e.family===t)},async numbers(e,n){let r=await t.family(e.id,c(e)),{limits:i}=r[0];return i?{limits:i,own:await t.thing(e.id,r,n)}:null},async show(e,{version:n,seed:r,numbers:i}){let a=await t.family(e.id,c(e)),[o,s]=a;if(!o.show)throw Error(o.about.waits??`nobody shows it yet`);let l=i??await t.thing(e.id,a,n),u=i===void 0?[]:o.wrong?.(l)??[];if(u.length)throw Error(u.join(`; `));return e.seeded=!o.about.alike,o.show(l,r,s)},async past(t){let n=s.get(t.id);if(!n||!e.night||!e.sheet)return[];let[r,i]=await Promise.all([e.night(),e.sheet()]);return $(n,ae(r),i)}}}export{$ as memoriesOf,Q as mingled,he as sourceOf,Z as thingsOf};