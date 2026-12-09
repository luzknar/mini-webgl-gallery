"use strict";

const vertexSource = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUV;
uniform mat4 uModel, uView, uProjection;
varying vec3 vPosition, vNormal;
varying vec2 vUV;
void main() {
    vec4 world = uModel * vec4(aPosition, 1.0);
    gl_Position = uProjection * uView * world;
    vPosition = world.xyz;
    vNormal = mat3(uModel) * aNormal;
    vUV = aUV;
}`;

const fragmentSource = `
precision mediump float;
varying vec3 vPosition, vNormal;
varying vec2 vUV;
uniform sampler2D uTexture;
uniform vec3 uTint, uEye, uLamp;
uniform float uPower, uSpecular;
uniform vec4 uId;
uniform bool uPicking, uTop;
void main() {
    if (uPicking) {
        gl_FragColor = uId;
        return;
    }
    vec3 base = texture2D(uTexture, vUV).rgb * uTint;
    if (uTop) {
        gl_FragColor = vec4(base, 1.0);
        return;
    }
    vec3 delta = uLamp - vPosition;
    float distanceToLight = length(delta);
    vec3 L = normalize(delta);
    vec3 N = normalize(vNormal);
    vec3 V = normalize(uEye - vPosition);
    float diffuse = max(dot(N, L), 0.0);
    float highlight = diffuse > 0.0 ? pow(max(dot(reflect(-L, N), V), 0.0), 26.0) : 0.0;
    float attenuation = 1.0 / (1.0 + 0.055 * distanceToLight * distanceToLight);
    vec3 color = base * (0.37 + uPower * attenuation * diffuse);
    color += vec3(1.0, 0.87, 0.73) * uPower * attenuation * uSpecular * highlight;
    gl_FragColor = vec4(color, 1.0);
}`;

const canvas = document.querySelector("#gallery");
const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
const room = { halfWidth: 5.6, halfDepth: 4.4, height: 3.45 };
const initial = { x: 0, z: 2.35, yaw: 0, pitch: 0 };
const camera = { ...initial };
const keys = new Set();
const movementCodes = new Set(["KeyW", "KeyA", "KeyS", "KeyD",
    "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);
const lamp = [0, 3.21, -1.7];
const get = id => document.getElementById(id);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
let topView = false;
let program, attributes, uniforms, picking;
let scene = [];

function createProgram() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(shader));
        }
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program));
    }
    return program;
}

function texture(image, repeat = false) {
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, repeat ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (repeat) gl.generateMipmap(gl.TEXTURE_2D);
    return handle;
}

function quad(points, normal, material, options = {}) {
    const { uvX = 1, uvY = 1, offset = [0, 0, 0], id = 0, view = "both" } = options;
    const uv = [[0, 0], [uvX, 0], [uvX, uvY], [0, uvY]];
    const vertices = new Float32Array([0, 1, 2, 0, 2, 3].flatMap(i =>
        [...points[i], ...normal, ...uv[i]]));
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    scene.push({ buffer, material, model: Mat4.translation(...offset), id, view });
}

function horizontal(x, z, halfX, halfZ, y, material, options) {
    quad([[-halfX, 0, halfZ], [halfX, 0, halfZ], [halfX, 0, -halfZ], [-halfX, 0, -halfZ]],
        [0, 1, 0], material, { ...options, offset: [x, y, z] });
}

function frameFace(wall, position, y, width, height, inset, material, id) {
    const x = width / 2;
    const h = height / 2;
    const face = [[-x,-h], [x,-h], [x,h], [-x,h]];
    if (wall === "north") {
        quad(face.map(([s, t]) => [s, t, 0]), [0, 0, 1], material,
            { offset: [position, y, -room.halfDepth + inset], id, view: "walk" });
    } else {
        quad(face.map(([s, t]) => [0, t, s]), [-1, 0, 0], material,
            { offset: [room.halfWidth - inset, y, position], id, view: "walk" });
    }
}

async function buildScene() {
    const { halfWidth: x, halfDepth: z, height: h } = room;
    const wall = { texture: texture(roomPattern(false), true), tint: [1, 1, 1] };
    const floor = { texture: texture(roomPattern(true), true), tint: [1, 1, 1] };
    const plain = document.createElement("canvas");
    plain.width = plain.height = 1;
    const context = plain.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0, 0, 1, 1);
    const white = texture(plain);
    const solid = tint => ({ texture: white, tint });
    const dark = solid([.28, .21, .16]);
    const mat = solid([.96, .91, .82]);
    horizontal(0, 0, x, z, 0, floor, { uvX: 5, uvY: 4 });
    quad([[-x,0,-z],[x,0,-z],[x,h,-z],[-x,h,-z]], [0,0,1], wall,
        { uvX: 6, uvY: 2, view: "walk" });
    quad([[x,0,z],[-x,0,z],[-x,h,z],[x,h,z]], [0,0,-1], wall,
        { uvX: 6, uvY: 2, view: "walk" });
    quad([[x,0,-z],[x,0,z],[x,h,z],[x,h,-z]], [-1,0,0], wall,
        { uvX: 5, uvY: 2, view: "walk" });
    quad([[-x,0,z],[-x,0,-z],[-x,h,-z],[-x,h,z]], [1,0,0], wall,
        { uvX: 5, uvY: 2, view: "walk" });
    quad([[-x,h,-z],[x,h,-z],[x,h,z],[-x,h,z]], [0,-1,0],
        solid([.84,.79,.71]), { view: "walk" });
    quad([[-.36,0,-.19],[.36,0,-.19],[.36,0,.19],[-.36,0,.19]], [0,-1,0],
        solid([1,.85,.57]), { offset: lamp, view: "walk" });

    // Top view uses a ceiling-free plan and horizontal artwork markers.
    for (const edge of [-1, 1]) {
        horizontal(0, edge * z, x + .12, .12, .07, dark, { view: "top" });
        horizontal(edge * x, 0, .12, z, .07, dark, { view: "top" });
    }
    const pictures = await Promise.all(artworks.map(art => artworkImage(art.drawing)));
    artworks.forEach((art, i) => {
        const material = { texture: texture(pictures[i]), tint: [1, 1, 1] };
        frameFace(art.wall, art.position, 1.74, 2.30, 1.67, .026, dark, art.id);
        frameFace(art.wall, art.position, 1.74, 2.20, 1.57, .039, mat, art.id);
        frameFace(art.wall, art.position, 1.74, 2.04, 1.36, .052, material, art.id);
        const north = art.wall === "north";
        const centerX = north ? art.position : x - .85;
        const centerZ = north ? -z + .8 : art.position;
        horizontal(centerX, centerZ, .85, .59, .08, dark, { view: "top", id: art.id });
        horizontal(centerX, centerZ, .78, .52, .09, material, { view: "top", id: art.id });
    });
}

function resize() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width === width && canvas.height === height && picking) return;
    canvas.width = width;
    canvas.height = height;
    if (picking) {
        gl.deleteFramebuffer(picking.framebuffer);
        gl.deleteTexture(picking.color);
        gl.deleteRenderbuffer(picking.depth);
    }
    picking = { framebuffer: gl.createFramebuffer(), color: gl.createTexture(), depth: gl.createRenderbuffer() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, picking.framebuffer);
    gl.bindTexture(gl.TEXTURE_2D, picking.color);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picking.color, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, picking.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, picking.depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("��ǰ ���ÿ� �����ӹ��۸� �ʱ�ȭ���� ���߽��ϴ�.");
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

function cameraMatrices() {
    const aspect = canvas.width / canvas.height;
    if (topView) {
        const eye = [0, 12, 0];
        const halfHeight = Math.max(5.05, 6.2 / aspect);
        const halfWidth = halfHeight * aspect;
        return {
            eye, view: Mat4.lookAt(eye, [0, 0, 0], [0, 0, -1]),
            projection: Mat4.ortho(-halfWidth, halfWidth, -halfHeight, halfHeight, .1, 30)
        };
    }
    const eye = [camera.x, 1.67, camera.z];
    const direction = [Math.sin(camera.yaw) * Math.cos(camera.pitch), Math.sin(camera.pitch),
        -Math.cos(camera.yaw) * Math.cos(camera.pitch)];
    const at = eye.map((value, i) => value + direction[i]);
    return { eye, view: Mat4.lookAt(eye, at, [0, 1, 0]),
        projection: Mat4.perspective(Math.PI / 3, aspect, .07, 40) };
}

function draw(forPicking = false) {
    const { eye, view, projection } = cameraMatrices();
    gl.bindFramebuffer(gl.FRAMEBUFFER, forPicking ? picking.framebuffer : null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(forPicking ? 0 : .14, forPicking ? 0 : .12, forPicking ? 0 : .105, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform1i(uniforms.uPicking, forPicking);
    gl.uniform1i(uniforms.uTop, topView);
    gl.uniformMatrix4fv(uniforms.uView, false, view);
    gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
    gl.uniform3fv(uniforms.uEye, eye);
    gl.uniform3fv(uniforms.uLamp, lamp);
    gl.uniform1f(uniforms.uPower, Number(get("light").value));
    gl.uniform1f(uniforms.uSpecular, Number(get("specular").value));
    for (const object of scene) {
        if (object.view !== "both" && object.view !== (topView ? "top" : "walk")) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, object.buffer);
        for (const [attribute, size, offset] of attributes) {
            gl.enableVertexAttribArray(attribute);
            gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 32, offset);
        }
        gl.uniformMatrix4fv(uniforms.uModel, false, object.model);
        gl.uniform4f(uniforms.uId, object.id / 255, 0, 0, 1);
        gl.uniform3fv(uniforms.uTint, object.material.tint);
        gl.bindTexture(gl.TEXTURE_2D, object.material.texture);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
}

function selectArtwork(event) {
    resize();
    const rect = canvas.getBoundingClientRect();
    const x = clamp(Math.floor((event.clientX - rect.left) * canvas.width / rect.width), 0, canvas.width - 1);
    const y = clamp(canvas.height - 1 - Math.floor((event.clientY - rect.top) * canvas.height / rect.height),
        0, canvas.height - 1);
    const pixel = new Uint8Array(4);
    draw(true);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const art = artworks.find(item => item.id === pixel[0]);
    get("workNumber").textContent = art ? "��ǰ " + String(art.id).padStart(2, "0") : "��ǰ ����";
    get("workTitle").textContent = art ? art.title : "��ǰ�� �����ϼ���";
    get("workDescription").textContent = art ? art.description
        : "���ð� �ȿ��� ��ǰ�� Ŭ���ϸ� �̸��� ������ �� �� �־��.";
}

function updateCamera(dt) {
    const axis = (positive, negative) => Number(keys.has(positive)) - Number(keys.has(negative));
    camera.yaw += axis("ArrowRight", "ArrowLeft") * 1.55 * dt;
    camera.pitch = clamp(camera.pitch + axis("ArrowUp", "ArrowDown") * 1.2 * dt, -1.05, 1.05);
    const forward = axis("KeyW", "KeyS");
    const right = axis("KeyD", "KeyA");
    const step = 2.55 * dt / Math.max(1, Math.hypot(forward, right));
    const sin = Math.sin(camera.yaw);
    const cos = Math.cos(camera.yaw);
    const limitX = room.halfWidth - .3;
    const limitZ = room.halfDepth - .3;
    camera.x = clamp(camera.x + (sin * forward + cos * right) * step, -limitX, limitX);
    camera.z = clamp(camera.z + (-cos * forward + sin * right) * step, -limitZ, limitZ);
}

function bindControls() {
    window.addEventListener("keydown", event => {
        if (!movementCodes.has(event.code) || event.altKey || event.ctrlKey || event.metaKey
            || ["INPUT", "BUTTON"].includes(event.target.tagName)) return;
        event.preventDefault();
        keys.add(event.code);
    });
    window.addEventListener("keyup", event => keys.delete(event.code));
    window.addEventListener("blur", () => keys.clear());
    canvas.addEventListener("click", selectArtwork);
    get("view").addEventListener("click", () => {
        topView = !topView;
        keys.clear();
        get("view").textContent = topView ? "1��Ī���� ���ư���" : "ž��� ����";
        get("view").setAttribute("aria-pressed", String(topView));
        get("mode").textContent = topView ? "���� ���� ž��" : "1��Ī ����";
        canvas.focus();
    });
    get("reset").addEventListener("click", () => {
        Object.assign(camera, initial);
        if (topView) get("view").click();
        canvas.focus();
    });
    for (const id of ["light", "specular"]) {
        get(id).addEventListener("input", () => {
            get(id + "Value").value = Number(get(id).value).toFixed(2);
        });
    }
}

async function start() {
    if (!gl) throw new Error("�� ���������� WebGL�� ����� �� �����ϴ�.");
    program = createProgram();
    attributes = [["aPosition", 3, 0], ["aNormal", 3, 12], ["aUV", 2, 24]]
        .map(([name, size, offset]) => [gl.getAttribLocation(program, name), size, offset]);
    uniforms = Object.fromEntries(["uModel", "uView", "uProjection", "uTexture", "uTint", "uEye",
        "uLamp", "uPower", "uSpecular", "uId", "uPicking", "uTop"]
        .map(name => [name, gl.getUniformLocation(program, name)]));
    gl.useProgram(program);
    gl.uniform1i(uniforms.uTexture, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    await buildScene();
    bindControls();
    let previous = performance.now();
    function render(now) {
        const dt = Math.min(Math.max((now - previous) / 1000, 0), .05);
        previous = now;
        if (!topView) updateCamera(dt);
        resize();
        draw();
        requestAnimationFrame(render);
    }
    resize();
    render(previous);
    canvas.dataset.ready = "true";
}

start().catch(error => {
    get("error").hidden = false;
    get("error").textContent = error.message;
    console.error(error);
});
