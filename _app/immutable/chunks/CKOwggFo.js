import{$n as e,Qn as t}from"./BEgaXznR.js";import{n}from"./QDO6eBvU.js";import{a as r,c as i,n as a,r as o}from"./_volC2w7.js";var s={uFiner:{value:new t(1,0)},uDice:{value:new e(0,0,0)}},c=!1,l=`
uniform vec2 uFiner;
uniform vec3 uDice;
${[`sampler2D`,`sampler3D`,`samplerCube`,`sampler2DArray`].map(e=>{let t=e===`sampler2D`?`vec2`:`vec3`;return`vec4 finerLook(${e} s, ${t} at) { return texture(s, at, uFiner.y); }
vec4 finerLook(${e} s, ${t} at, float by) { return texture(s, at, by + uFiner.y); }`}).join(`
`)}
float finerLook(sampler2DShadow s, vec3 at) { return texture(s, at); }
float finerLook(samplerCubeShadow s, vec4 at) { return texture(s, at); }
#define texture finerLook
#define dFdx(v) (uFiner.x * dFdx(v))
#define dFdy(v) (uFiner.x * dFdy(v))
#define fwidth(v) (uFiner.x * fwidth(v))
float finerDice() {
	return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uDice.yz, vec2(0.06711056, 0.00583715))));
}
`,u=`#include <alphahash_fragment>
	if (diffuseColor.a < finerDice() * uDice.x) discard;`,d=`interleavedGradientNoise( gl_FragCoord.xy )`,f=`
#include <share_of>
`,p=n;p.share_of=`float shareOf(float a) { return a; }`;var m=`float shareOf(float a) {
	return a < -1.0 || a >= 102.0 ? min(abs(a) / ${a}.0, 1.0) : a < 2.0 ? a : mod(a, 2.0);
}`;function h(){if(c)return;c=!0;let{shadowmap_pars_fragment:e}=n;if(!e.includes(d))throw Error(`the shadows are looked up differently now`);p.share_of=m,n.shadowmap_pars_fragment=e.replaceAll(d,`interleavedGradientNoise( gl_FragCoord.xy + uDice.yz )`)}function g(e,t){if(!c||(e.transparent&&v(e),!(e.depthTest||e.depthWrite))||(Object.assign(t.uniforms,s),t.fragmentShader.includes(l)))return;t.fragmentShader=l+(e.alphaToCoverage?t.fragmentShader.replace(`#include <alphahash_fragment>`,u):t.fragmentShader);let n=r.get(e);n&&!e.transparent&&y(t,n)}function _(e){let{who:t=``,where:n=``}=c&&r.get(e)||{};return t+n}function v(e){let{blending:t,premultipliedAlpha:n,blendSrcAlpha:o,blendDstAlpha:s}=e;if(o!==null||s!==null)return;if(t===1||t===2)e.blending=5,e.blendEquation=100,e.blendSrc=n?201:204,e.blendDst=t===2?201:205;else if(t!==5)return;let c=r.has(e),l=c||i.has(e);e.blendSrcAlpha=l?213:200,e.blendDstAlpha=201,l&&(e.blendAlpha=a),c&&(e.blendEquationAlpha=102)}function y(e,{who:t,uniforms:n,where:r=`true`}){Object.assign(e.uniforms,n);let i=u.replace(`finerDice()`,`(vMover > 49.5 ? 0.5 : finerDice())`);e.vertexShader=o+x(e.vertexShader,`${t} vMover = placeOf(mover);`),e.fragmentShader=`flat varying float vMover;\n${x(e.fragmentShader.replace(u,i),`gl_FragColor.a = min(gl_FragColor.a, 1.0) + (${r} ? uDice.x * 2.0 * vMover : 0.0);`)}`}var b=/void\s+main\s*\(\s*\)/;function x(e,t){if(!b.test(e))throw Error(`a surface that moves has no beginning`);return`${e.replace(b,`void drawnAsEver()`)}
void main() { drawnAsEver(); int mover = 0; ${t} }`}function S(e,t){s.uFiner.value.set(1/e,-Math.log2(e));let n=t%64*5.588238;s.uDice.value.set(1,n,n)}function C(){s.uFiner.value.set(1,0),s.uDice.value.set(0,0,0)}export{_ as a,g as i,h as n,S as o,C as r,f as t};