"use strict";

// Column-major matrices, ready for WebGL uniformMatrix4fv.
const Mat4 = {
    translation(x, y, z) {
        return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    },
    lookAt(eye, at, up) {
        const normalize = v => v.map(value => value / Math.hypot(...v));
        const cross = (a, b) => [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]
        ];
        const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
        const z = normalize(eye.map((value, i) => value - at[i]));
        const x = normalize(cross(up, z));
        const y = cross(z, x);
        return new Float32Array([
            x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
            -dot(x, eye), -dot(y, eye), -dot(z, eye), 1
        ]);
    },
    perspective(fov, aspect, near, far) {
        const f = 1 / Math.tan(fov / 2);
        return new Float32Array([
            f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1,
            0, 0, 2 * far * near / (near - far), 0
        ]);
    },
    ortho(left, right, bottom, top, near, far) {
        return new Float32Array([
            2 / (right - left), 0, 0, 0, 0, 2 / (top - bottom), 0, 0,
            0, 0, -2 / (far - near), 0,
            -(right + left) / (right - left), -(top + bottom) / (top - bottom),
            -(far + near) / (far - near), 1
        ]);
    }
};
