"use strict";

const artworks = [
    {
        id: 1, title: "�ܱ�", description: "�ذ� �� �� �� �ɼ��� ���� ���� ��ģ �������� ǥ���� ǳ��.",
        wall: "north", position: -3,
        drawing: '<rect width="768" height="512" fill="#d88860"/><circle cx="500" cy="168" r="86" fill="#f4cf89"/><path d="M0 290 116 200 200 235 315 132 449 269 559 207 768 290V512H0" fill="#855068"/><path d="M0 356 124 284 249 327 382 244 491 328 607 263 768 329V512H0" fill="#504662"/><path d="M0 413 171 363 301 396 465 335 617 374 768 340V512H0" fill="#302e47"/><path d="M120 456h522 M220 480h330" stroke="#ec986d" stroke-width="4" opacity=".65"/>'
    },
    {
        id: 2, title: "������ ���", description: "���� �ٸ� �������� ��ģ ���� ������ ������ �������� �׸���.",
        wall: "north", position: 0,
        drawing: '<rect width="768" height="512" fill="#143845"/><g fill="none" stroke-linecap="round"><path d="M-30 120C130 40 226 178 389 96S651 58 790 133 M-30 158C130 78 226 216 389 134S651 96 790 171 M-30 196C130 116 226 254 389 172S651 134 790 209 M-30 234C130 154 226 292 389 210S651 172 790 247" stroke="#65b8ac" stroke-width="7"/><path d="M-30 277C130 197 226 335 389 253S651 215 790 290 M-30 315C130 235 226 373 389 291S651 253 790 328 M-30 353C130 273 226 411 389 329S651 291 790 366 M-30 391C130 311 226 449 389 367S651 329 790 404 M-30 429C130 349 226 487 389 405S651 367 790 442" stroke="#b6d8bd" stroke-width="5"/></g>'
    },
    {
        id: 3, title: "â �ʸ�", description: "â���� �ٸ� ������ ������ ���� ������ ��� ����� ��Ҵ�.",
        wall: "north", position: 3,
        drawing: '<rect width="768" height="512" fill="#e6ba7d"/><path d="M0 355 768 104V512H0" fill="#bd7245"/><rect x="146" y="66" width="475" height="380" rx="4" fill="#513b37"/><path fill="#eadb9f" d="M170 90h197v156H170z"/><path fill="#9baa84" d="M389 90h208v156H389z"/><path fill="#db9059" d="M170 268h197v154H170z"/><path fill="#e8bea0" d="M389 268h208v154H389z"/><path d="m170 246 197-156h-72L170 190z M389 422l208-153h-73L389 369z" fill="#fff5c7" opacity=".56"/>'
    },
    {
        id: 4, title: "���� �˵�", description: "���� ���� �񽺵��� ������ ��ġ�� ���ϴÿ� �� �ִ� �༺�� ǥ���ߴ�.",
        wall: "east", position: -1,
        drawing: '<rect width="768" height="512" fill="#28253b"/><g fill="#f3d7b0"><circle cx="77" cy="79" r="5"/><circle cx="140" cy="338" r="5"/><circle cx="222" cy="117" r="4"/><circle cx="652" cy="97" r="5"/><circle cx="611" cy="356" r="7"/><circle cx="704" cy="261" r="4"/><circle cx="290" cy="431" r="4"/></g><circle cx="379" cy="248" r="136" fill="#bd7796"/><circle cx="343" cy="213" r="87" fill="#e3a7aa"/><ellipse cx="379" cy="248" rx="253" ry="69" transform="rotate(-18 379 248)" fill="none" stroke="#f0cd9c" stroke-width="11"/><path d="M467 145a136 136 0 0 0-220 65" fill="none" stroke="#b56e93" stroke-width="8"/>'
    }
];

function artworkImage(drawing) {
    const image = new Image();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="768" height="512" viewBox="0 0 768 512">'
        + drawing + "</svg>";
    return new Promise((resolve, reject) => {
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("��ǰ �̹����� �ҷ��� �� �����ϴ�."));
        image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
}

function roomPattern(floor) {
    const image = document.createElement("canvas");
    image.width = image.height = 128;
    const ctx = image.getContext("2d");
    ctx.fillStyle = floor ? "#afa08a" : "#ddd0b9";
    ctx.fillRect(0, 0, 128, 128);
    if (floor) {
        ctx.fillStyle = "#a59883";
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillRect(64, 64, 64, 64);
        ctx.strokeStyle = "#887962";
        ctx.strokeRect(0, 0, 128, 128);
        ctx.strokeRect(0, 0, 64, 64);
        ctx.strokeRect(64, 64, 64, 64);
    }
    let seed = 23;
    for (let i = 0; i < 2400; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const x = seed >>> 25;
        const y = (seed >>> 16) & 127;
        ctx.fillStyle = i % 2 ? "#fff1d615" : "#57472f14";
        ctx.fillRect(x, y, 1, 1);
    }
    return image;
}
