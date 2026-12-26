const radii = { small: 16, medium: 25, large: 36 };
const columns = 4;
const rows = 3;
const speed = 250; // CSS pixels per second
const red = '#ff536c';

function circle(ctx, x, y, r, color, width = 0) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (width) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}

// Fold the full displacement back into the field, even across multiple bounces.
function reflect(position, velocity, dt, min, max) {
  const span = max - min;
  const offset = (position - min + velocity * dt) % (span * 2);
  const distance = offset < 0 ? offset + span * 2 : offset;
  return distance <= span
    ? [min + distance, velocity]
    : [max - (distance - span), -velocity];
}

export class Range {
  constructor(canvas, mode, size) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.color = getComputedStyle(canvas).getPropertyValue('--accent').trim();
    this.mode = mode;
    this.size = size;
    this.effects = [];
    this.resize();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const target = this.target;
    this.dpr = devicePixelRatio;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.ctx.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.radius = Math.min(radii[this.size], width / (columns * 2.4), height / (rows * 2.4));
    this.margin = Math.min(this.radius + 14, width / 4, height / 4);
    if (target && this.mode !== 'grid') {
      target.x = Math.max(this.margin, Math.min(width - this.margin, target.x * width / this.width));
      target.y = Math.max(this.margin, Math.min(height - this.margin, target.y * height / this.height));
    }
    this.width = width;
    this.height = height;
    if (target && this.mode === 'grid') Object.assign(target, this.cell(target.index));
    this.effects.length = 0;
  }

  cell(index) {
    return {
      x: (index % columns + .5) * this.width / columns,
      y: (Math.floor(index / columns) + .5) * this.height / rows,
    };
  }

  spawn(elapsed) {
    if (this.mode === 'grid') {
      const count = columns * rows;
      const index = this.target
        ? (this.target.index + 1 + Math.floor(Math.random() * (count - 1))) % count
        : Math.floor(Math.random() * count);
      this.target = { ...this.cell(index), index, born: elapsed };
      return;
    }
    const angle = Math.random() * Math.PI * 2;
    let x, y;
    for (let i = 0; i < 24; i++) {
      x = this.margin + Math.random() * (this.width - 2 * this.margin);
      y = this.margin + Math.random() * (this.height - 2 * this.margin);
      if (!this.target || Math.hypot(this.target.x - x, this.target.y - y) > this.radius * 3) break;
    }
    this.target = { x, y, born: elapsed, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) };
  }

  move(deltaMs) {
    if (this.mode !== 'moving') return;
    const t = this.target;
    [t.x, t.vx] = reflect(t.x, t.vx, deltaMs / 1000, this.margin, this.width - this.margin);
    [t.y, t.vy] = reflect(t.y, t.vy, deltaMs / 1000, this.margin, this.height - this.margin);
  }

  contains(x, y) {
    return Math.hypot(x - this.target.x, y - this.target.y) <= this.radius;
  }

  draw(elapsed, pointer) {
    const { ctx, width, height, target, color, radius } = this;
    ctx.clearRect(0, 0, width, height);
    if (this.mode === 'grid') {
      ctx.strokeStyle = '#ffffff18';
      ctx.lineWidth = 1;
      for (let i = 0; i < columns * rows; i++) {
        const { x, y } = this.cell(i);
        const w = width / columns, h = height / rows;
        ctx.strokeRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6);
        circle(ctx, x, y, radius, '#ffffff1c', 1);
        circle(ctx, x, y, 2, '#ffffff44');
      }
    } else {
      ctx.fillStyle = '#ffffff14';
      for (let x = width / 2 % 48; x < width; x += 48) {
        for (let y = height / 2 % 48; y < height; y += 48) ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
    if (target) {
      const { x, y } = target;
      ctx.shadowBlur = 16 * this.dpr;
      ctx.shadowColor = color + '99';
      circle(ctx, x, y, radius, color);
      ctx.shadowBlur = 0;
      circle(ctx, x, y, radius * .72, '#121620');
      circle(ctx, x, y, radius * .52, color);
      circle(ctx, x, y, radius * .32, '#121620');
      circle(ctx, x, y, radius * .17, '#ffffff');
    }
    this.effects = this.effects.filter(fx => elapsed - fx.born < 440);
    for (const fx of this.effects) this.drawEffect(fx, (elapsed - fx.born) / 440);
    if (!pointer) return;
    const { x, y } = pointer;
    const last = this.effects.at(-1);
    const missed = last && !last.points && elapsed - last.born < 155;
    ctx.beginPath();
    for (const d of [-1, 1]) {
      ctx.moveTo(x + d * 4, y);
      ctx.lineTo(x + d * 13, y);
      ctx.moveTo(x, y + d * 4);
      ctx.lineTo(x, y + d * 13);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#080b11';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = missed ? red : '#ffffff';
    ctx.stroke();
    circle(ctx, x, y, 1.5, ctx.strokeStyle);
  }

  drawEffect({ x, y, points }, phase) {
    const { ctx, color, radius } = this;
    ctx.save();
    ctx.globalAlpha = 1 - phase;
    if (points) {
      circle(ctx, x, y, radius * (1 + phase * 1.6), color, 2);
      for (let i = 0; i < 12; i++) {
        const r = radius + (i % 3 + 2) * 13 * Math.sqrt(phase);
        circle(ctx, x + r * Math.cos(i * .524), y + r * Math.sin(i * .524), 2, color);
      }
      ctx.fillStyle = 'white';
      ctx.font = 'bold 19px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('+' + points, x, Math.max(20, y - radius - phase * 46));
    } else {
      circle(ctx, x, y, 5 + phase * 15, red, 2);
    }
    ctx.restore();
  }
}