const canvas = document.querySelector("canvas");
const sandbox = new GlslCanvas(canvas);

sandbox.load(frag);
sandbox.setUniform("displacement", "./assets/displacement.jpg");
sandbox.setUniform("u_motion_time", 0);
