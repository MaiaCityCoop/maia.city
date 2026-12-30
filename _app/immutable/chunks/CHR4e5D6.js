function e(e,t){let n=Math.sqrt(1-Math.min(e+t,.99));return(1-n)/(1+n)}var t=.4,n=`
 
vec3 leafScatter(vec3 leaf, vec3 through, float cosine) {
	float b = 3.14159265 - acos(clamp(cosine, -0.9999, 0.9999));
	float s = sin(b), c = cos(b);
	return ((leaf + through) * (s - b * c) + 3.14159265 * through * c) / 9.42477796;
}
float leafDepth(float sun, float eye) {
	return 0.5 * sun / (sun + eye) + 0.5 * min(1.25 * sun, 0.85);
}
 
float leafGloss(float cosine) {
	float half_ = sqrt(max(0.5 + 0.5 * cosine, 0.0));
	return (0.034 + 0.966 * pow(max(1.0 - half_, 0.0), 5.0)) / 8.0;
}
vec3 underSky(vec3 leaf, vec3 through) {
	vec3 root = sqrt(1.0 - min(leaf + through, vec3(0.99)));
	return (1.0 - root) / (1.0 + root);
}
`,r={spring:{leaf:[.142,.205,.074],through:[.12,.2,.038],poor:[.198,.216,.094],straw:[.3,.25,.14],dry:.16,tall:.8,laid:.05,fallen:0,daisy:55,dandelion:16,clock:3,clover:0,sown:8},summer:{leaf:[.157,.2,.08],through:[.125,.178,.04],poor:[.232,.224,.112],straw:[.36,.29,.155],dry:.33,tall:1,laid:.1,fallen:.006,daisy:16,dandelion:1.6,clock:1.2,clover:14,sown:80},autumn:{leaf:[.145,.178,.076],through:[.126,.162,.038],poor:[.222,.205,.104],straw:[.3,.22,.11],dry:.36,tall:.85,laid:.25,fallen:.2,daisy:5,dandelion:.8,clock:.3,clover:2,sown:1.5},winter:{leaf:[.128,.158,.07],through:[.104,.118,.036],poor:[.21,.186,.112],straw:[.27,.215,.135],dry:.34,tall:.55,laid:.5,fallen:.015,daisy:.8,dandelion:0,clock:0,clover:0,sown:0}},i=(e,t,n)=>{let r=Math.min(Math.max((n-e)/(t-e),0),1);return r*r*(3-2*r)};function a(e){if(e.season!==`winter`)return 0;let t=1-i(9.5,12.5,e.hour)+i(20,23,e.hour),n=(1-i(.5,.9,e.cover))*(1-i(4,8,e.wind));return Math.min(t,1)*n*(1-Math.min(e.rain*4+e.wet,1))}export{e as a,t as i,a as n,n as r,r as t};