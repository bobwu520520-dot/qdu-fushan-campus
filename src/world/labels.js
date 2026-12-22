import * as THREE from 'three';

/**
 * 地标标签：CanvasTexture + Sprite，默认关闭，可在 UI 中开启。
 */
export function buildLabels({ scene, config }) {
  const group = new THREE.Group();
  group.name = 'landmark-labels';
  group.visible = false;

  const sprites = [];
  for (const item of config.labels) {
    const W = 512;
    const H = 168;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 背景胶囊
    const x = 14;
    const y = 12;
    const w = W - 28;
    const h = 112;
    const r = 30;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 16, 26, 0.82)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(214, 178, 106, 0.92)';
    ctx.stroke();

    // 指向小三角
    ctx.beginPath();
    ctx.moveTo(W / 2 - 16, y + h - 1);
    ctx.lineTo(W / 2 + 16, y + h - 1);
    ctx.lineTo(W / 2, y + h + 24);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 16, 26, 0.82)';
    ctx.fill();

    // 标题
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff7e8';
    ctx.font = '600 50px "Songti SC", "STSong", "SimSun", "Microsoft YaHei", serif';
    ctx.fillText(item.text, W / 2, y + 46);
    // 副标题
    ctx.fillStyle = 'rgba(224, 196, 140, 0.9)';
    ctx.font = '500 21px Georgia, "Times New Roman", serif';
    const sub = (item.sub || '').split('').join(' ');
    ctx.fillText(sub, W / 2, y + 88);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(item.pos[0], item.pos[1], item.pos[2]);
    const s = 0.024;
    sprite.scale.set(W * s, H * s, 1);
    sprite.renderOrder = 999;
    group.add(sprite);
    sprites.push(sprite);
  }

  scene.add(group);
  return {
    group,
    sprites,
    setVisible(v) {
      group.visible = !!v;
    }
  };
}

export default buildLabels;
