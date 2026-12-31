// The lamp over the bed in the wall. Worked out only for what is inside the recess, whatever it is made of, so that
// the bedding, Milo and Lucy lie in the same light; no real-time lamp and no shadow map (compare bathroom-lighting.js).
export function applyBerthLightingShader(shader,berths){
  if(!berths.length)return;
  const declarations=[],sections=[];
  berths.forEach((berth,i)=>{
    Object.assign(shader.uniforms,{[`berthPower${i}`]:berth.power,[`berthBedside${i}`]:berth.bedside,[`berthOrigin${i}`]:berth.origin});
    declarations.push(`uniform float berthPower${i}; uniform float berthBedside${i}; uniform vec3 berthOrigin${i};`);
    sections.push(`{
      vec3 p = vCabinBootWorld - berthOrigin${i};
      if (abs(p.x) < 1.20 && p.y > 0.40 && p.y < 1.80 && p.z > -2.90 && p.z < -1.60) {
        float inside = 1.0 - smoothstep(-1.80, -1.60, p.z);
        // The tube on the rear wall: a line of light, felt from its nearest point.
        vec3 toTube = vec3(clamp(p.x, -0.62, 0.28), 1.62, -2.60) - p;
        float away = length(toTube);
        float facing = 0.24 + 0.76 * max(0.0, dot(n, toTube / max(away, 0.001)));
        vec3 glow = vec3(1.0, 0.70, 0.40) * berthPower${i} * facing * 1.05 / (0.42 + away * away * 1.9);
        // What the cream lining throws back.
        glow += vec3(1.0, 0.74, 0.48) * berthPower${i} * 0.16;
        // The reading lamp by the pillow.
        vec3 toBulb = vec3(-0.825, 1.43, -2.44) - p;
        float reach = length(toBulb);
        float cone = smoothstep(0.52, 0.86, dot(-toBulb / max(reach, 0.001), vec3(0.3576, -0.9045, 0.2314)));
        glow += vec3(1.0, 0.72, 0.42) * berthBedside${i} * cone * (0.2 + 0.8 * max(0.0, dot(n, toBulb / max(reach, 0.001)))) * 0.85 / (0.35 + reach * reach * 2.0);
        // The lamps of the deck come in only through the opening.
        return mix(shaded, shaded * mix(0.66, 0.44, 1.0 - smoothstep(-2.65, -1.75, p.z)) + albedo * glow, inside);
      }
    }`);
  });
  shader.fragmentShader=shader.fragmentShader.replace('void main() {',`
    ${declarations.join('\n')}
    vec3 berthLight(vec3 shaded, vec3 albedo, vec3 n) {
      ${sections.join('\n')}
      return shaded;
    }
    void main() {`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',
    'gl_FragColor.rgb = berthLight(gl_FragColor.rgb, diffuseColor.rgb, inverseTransformDirection(normal, viewMatrix));\n#include <tonemapping_fragment>');
}
