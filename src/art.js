// Mode illustrations are painted once at display resolution, outside the game loop.
const TAU = Math.PI * 2;

function line(ctx, x, y, endX, endY, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
}

function disc(ctx, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
}

function glow(ctx, x, y, radius, color, height = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, height);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + '00');
  disc(ctx, radius, gradient);
  ctx.restore();
}

function bullseye(ctx, x, y, size, color, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 80, size / 80);
  ctx.rotate(tilt);
  glow(ctx, 0, 0, 128, color + '45');
  ctx.scale(.88, 1);
  const edge = ctx.createLinearGradient(0, -80, 0, 80);
  for (const [k, c] of [[0, '#eef4ff'], [.12, '#505964'], [.24, '#151921'],
    [.46, '#303943'], [.57, '#101419'], [.8, '#40464e'], [1, '#0c1017']]) {
    edge.addColorStop(k, c);
  }
  // Extrude the dark outer rim and inset a strip of light.
  for (let i = 18; i > 0; i--) {
    ctx.translate(-i, 0);
    disc(ctx, 80, i >= 10 && i <= 12 ? color : edge);
    ctx.translate(i, 0);
  }
  disc(ctx, 81, edge);
  disc(ctx, 79, '#080b0e');
  disc(ctx, 76, color);
  disc(ctx, 74, '#151b20');
  for (let i = 0; i < 60; i++) {
    line(ctx, 0, 69, 0, 73, i % 5 ? '#657076' : '#ffffff', i % 5 ? .8 : 2);
    ctx.rotate(TAU / 60);
  }
  const paint = ctx.createLinearGradient(-24, -68, 20, 68);
  paint.addColorStop(0, '#fcffff');
  paint.addColorStop(.23, color);
  paint.addColorStop(.85, color);
  paint.addColorStop(1, '#ffffff');
  const dark = ctx.createLinearGradient(0, -68, 0, 68);
  dark.addColorStop(0, '#313a40');
  dark.addColorStop(.5, '#10141a');
  dark.addColorStop(1, '#06080c');
  for (const radius of [66, 40, 14]) {
    disc(ctx, radius + 1, '#030607');
    disc(ctx, radius, paint);
    if (radius > 14) {
      disc(ctx, radius - 12, '#fbffff');
      disc(ctx, radius - 13, dark);
    }
  }
  glow(ctx, -12, -46, 68, '#ffffff20');
  glow(ctx, 0, 0, 30, color + '60');
  ctx.restore();
}

function scope(ctx, color) {
  ctx.save();
  ctx.translate(175, 134);
  ctx.strokeStyle = color + '44';
  for (const radius of [106, 135]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 120; i++) {
    line(ctx, 0, i % 5 ? 109 : 108, 0, i % 5 ? 112 : 116, color + '88');
    ctx.rotate(TAU / 120);
  }
  for (let i = 0; i < 4; i++) {
    line(ctx, 0, 92, 0, 176, color + '80');
    line(ctx, 0, 94, 0, 108, color, 2);
    ctx.rotate(TAU / 4);
  }
  ctx.restore();
  bullseye(ctx, 181, 134, 78, color, -.24);
}

function grid(ctx, color) {
  ctx.save();
  ctx.translate(175, 133);
  ctx.transform(1, -.11, .09, 1, 0, 0);
  for (let i = -3; i <= 3; i++) {
    for (let j = -2; j <= 2; j++) {
      const x = i * 84, y = j * 75;
      ctx.beginPath();
      ctx.roundRect(x - 39, y - 34, 78, 68, 6);
      ctx.strokeStyle = color + '55';
      ctx.stroke();
      ctx.fillStyle = color + '09';
      ctx.fill();
      line(ctx, x - 4, y, x + 4, y, color + '99');
      line(ctx, x, y - 4, x, y + 4, color + '99');
    }
  }
  for (const [x, y] of [[-84, 0], [0, -75], [84, 0], [0, 75]]) {
    bullseye(ctx, x + 3, y, 32, color, -.1);
  }
  ctx.restore();
}

function moving(ctx, color) {
  ctx.save();
  ctx.translate(228, 131);
  ctx.rotate(-.24);
  for (let i = 0; i < 44; i++) {
    const y = (i * 43 % 149) - 74;
    const grad = ctx.createLinearGradient(-265, y, -30, y);
    grad.addColorStop(0, color + '00');
    grad.addColorStop(1, i % 3 ? color + '88' : '#fff5ff');
    line(ctx, -260 + (i * 13 % 141), y, 0, y, grad, i % 5 ? 1 : 4);
  }
  glow(ctx, -79, 0, 178, color + '88', .46);
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-51 * i, 0, 56, 70, 0, 1.9, 4.4);
    ctx.lineWidth = 2;
    ctx.strokeStyle = color + ['aa', '66', '33'][i - 1];
    ctx.stroke();
  }
  bullseye(ctx, 0, 0, 78, color, -.12);
  ctx.restore();
}

function draw(canvas, mode, color) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  const ctx = canvas.getContext('2d');
  const scale = Math.min(canvas.width / 300, canvas.height / 245);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-175, -124);
  ctx.fillStyle = '#101318';
  ctx.fillRect(-200, -200, 750, 650);
  glow(ctx, 175, 139, 214, color + '36');
  for (let i = -10; i <= 10; i++) {
    line(ctx, 175 + i * 19, 185, 175 + i * 104, 295, color + '29');
    line(ctx, -100, 185 + i * i, 450, 185 + i * i, color + '19');
  }
  glow(ctx, 175, 223, 126, color + '50', .1);
  ({ static: scope, grid, moving })[mode](ctx, color);
  for (let i = 0; i < 108; i++) {
    const x = (i * 73) % 350, y = (i * i * 17) % 247;
    if (Math.hypot(x - 175, y - 130) < 95) continue;
    ctx.fillStyle = color + (i % 4 ? '55' : 'cc');
    ctx.fillRect(x, y, 1 + i % 3, 1 + i % 2);
  }
  const shade = ctx.createLinearGradient(0, -10, 0, 76);
  shade.addColorStop(0, '#101318');
  shade.addColorStop(1, '#10131800');
  ctx.fillStyle = shade;
  ctx.fillRect(-200, -200, 750, 276);
}

export function illustrate(buttons) {
  for (const button of buttons) {
    const color = getComputedStyle(button).getPropertyValue('--accent').trim();
    draw(button.querySelector('canvas'), button.dataset.mode, color);
  }
}