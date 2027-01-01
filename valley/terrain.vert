varying vec3 p, N, bands;
varying vec2 pig;
attribute vec3 info;
attribute vec2 panel;
void main(){
 vec4 world=modelMatrix*vec4(position,1.);
 p=world.xyz;
 N=mat3(modelMatrix)*normal;
 pig=panel;
 bands=info;
 gl_Position=projectionMatrix*viewMatrix*world;
}