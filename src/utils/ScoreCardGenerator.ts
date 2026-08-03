import Phaser from 'phaser';

/**
 * Generates a branded score card image for sharing on social media.
 * Uses Canvas 2D API — no external dependencies.
 */
export function generateScoreCard(score: number, bestScore: number, zone: string): void {
  const W = 600;
  const H = 400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // === Background gradient (sky) ===
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#87CEEB');
  grad.addColorStop(1, '#E0F0FF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // === Mountain silhouettes ===
  ctx.fillStyle = 'rgba(74, 124, 89, 0.35)';
  ctx.beginPath();
  ctx.moveTo(0, 300);
  ctx.lineTo(80, 240); ctx.lineTo(160, 280); ctx.lineTo(250, 220);
  ctx.lineTo(350, 260); ctx.lineTo(430, 210); ctx.lineTo(520, 250);
  ctx.lineTo(600, 230); ctx.lineTo(600, 300);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(74, 124, 89, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 330);
  ctx.lineTo(100, 270); ctx.lineTo(200, 310); ctx.lineTo(300, 260);
  ctx.lineTo(400, 290); ctx.lineTo(500, 250); ctx.lineTo(600, 280);
  ctx.lineTo(600, 330);
  ctx.closePath();
  ctx.fill();

  // === Ground ===
  ctx.fillStyle = '#8B7355';
  ctx.fillRect(0, 330, W, 70);

  // === Kullu border pattern (top) ===
  ctx.fillStyle = '#C0392B';
  ctx.fillRect(0, 0, W, 12);
  ctx.fillStyle = '#27AE60';
  ctx.fillRect(0, 3, W, 3);
  ctx.fillStyle = '#F1C40F';
  ctx.fillRect(0, 8, W, 2);

  // === Kullu border pattern (bottom) ===
  ctx.fillStyle = '#C0392B';
  ctx.fillRect(0, H - 12, W, 12);
  ctx.fillStyle = '#27AE60';
  ctx.fillRect(0, H - 9, W, 3);
  ctx.fillStyle = '#F1C40F';
  ctx.fillRect(0, H - 4, W, 2);

  // === Title ===
  ctx.textAlign = 'center';
  ctx.font = 'bold 48px "Arial Black", Arial, sans-serif';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5;
  ctx.strokeText('HILL RUN', W / 2, 65);
  ctx.fillStyle = '#2B5EA7';
  ctx.fillText('HILL RUN', W / 2, 65);

  // === Subtitle ===
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = '#4A7C59';
  ctx.fillText('A Himachal Adventure', W / 2, 90);

  // === Score (big and bold) ===
  ctx.font = 'bold 72px "Arial Black", Arial, sans-serif';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.strokeText(`${score}`, W / 2, 185);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(`${score}`, W / 2, 185);

  // === "SCORE" label ===
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('SCORE', W / 2, 205);

  // === Zone label ===
  ctx.font = '18px Arial, sans-serif';
  ctx.fillStyle = '#2B5EA7';
  ctx.fillText(`Zone: ${zone}`, W / 2, 240);

  // === Best score ===
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = '#999999';
  ctx.fillText(`Best: ${bestScore}`, W / 2, 265);

  // === Footer / branding ===
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = '#777777';
  ctx.fillText('hillrun.fun', W / 2, H - 22);

  // === Save / Share ===
  canvas.toBlob((blob) => {
    if (!blob) return;

    const file = new File([blob], 'hillrun-score.png', { type: 'image/png' });

    // Try Web Share API with file support (mobile)
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      navigator.share({
        files: [file],
        title: 'Hill Run Score',
        text: `I scored ${score} in Hill Run! Can you beat me? hillrun.fun`,
      }).catch(() => {
        // User cancelled or share failed — fall back to download
        downloadBlob(blob);
      });
    } else {
      downloadBlob(blob);
    }
  }, 'image/png');
}

function downloadBlob(blob: Blob, filename: string = 'hillrun-score.png'): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Khatam Card — a 600x600 death meme: the killer obstacle blown up large, its
 * Himachali death caption as headline, and a rotated "KHAPP HO GYI" stamp.
 * Needs a live Phaser scene to pull the obstacle's already-generated texture.
 */
export function generateDeathMemeCard(scene: Phaser.Scene, score: number, obstacleKey: string, zone: string, caption: string): void {
  const W = 600;
  const H = 600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark, dramatic background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2A1010');
  grad.addColorStop(1, '#4A1818');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Ominous mountain silhouette
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.moveTo(0, 430);
  ctx.lineTo(90, 350); ctx.lineTo(180, 400); ctx.lineTo(280, 330);
  ctx.lineTo(380, 380); ctx.lineTo(470, 320); ctx.lineTo(560, 370);
  ctx.lineTo(600, 350); ctx.lineTo(600, 430);
  ctx.closePath();
  ctx.fill();

  // Kullu border pattern (top + bottom)
  ctx.fillStyle = '#C0392B';
  ctx.fillRect(0, 0, W, 12);
  ctx.fillStyle = '#27AE60';
  ctx.fillRect(0, 3, W, 3);
  ctx.fillStyle = '#F1C40F';
  ctx.fillRect(0, 8, W, 2);
  ctx.fillStyle = '#C0392B';
  ctx.fillRect(0, H - 12, W, 12);
  ctx.fillStyle = '#27AE60';
  ctx.fillRect(0, H - 9, W, 3);
  ctx.fillStyle = '#F1C40F';
  ctx.fillRect(0, H - 4, W, 2);

  ctx.textAlign = 'center';

  // Title
  ctx.font = 'bold 26px "Arial Black", Arial, sans-serif';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.strokeText('HILL RUN', W / 2, 42);
  ctx.fillStyle = '#FF6666';
  ctx.fillText('HILL RUN', W / 2, 42);

  // Death caption headline
  ctx.font = 'bold 24px "Arial Black", Arial, sans-serif';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.strokeText(caption, W / 2, 88);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(caption, W / 2, 88);

  // Killer obstacle sprite, blown up and centered. drawImage's target width/height
  // are computed from the ACTUAL returned image dimensions (which may already be
  // 2x-upscaled by AssetGenerator) — scaling to fit a fixed box this way is safe
  // regardless of the source's native resolution.
  const tex = scene.textures.get(obstacleKey);
  if (tex && tex.key !== '__MISSING') {
    const srcImage = tex.getSourceImage() as HTMLCanvasElement;
    if (srcImage && srcImage.width) {
      const maxDim = 250;
      const scale = maxDim / Math.max(srcImage.width, srcImage.height);
      const drawW = srcImage.width * scale;
      const drawH = srcImage.height * scale;
      const drawX = (W - drawW) / 2;
      const drawY = 110 + (280 - drawH) / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
      ctx.shadowBlur = 20;
      ctx.drawImage(srcImage, drawX, drawY, drawW, drawH);
      ctx.restore();
    }
  }

  // Stats line
  ctx.font = '18px Arial, sans-serif';
  ctx.fillStyle = '#FFCCCC';
  ctx.fillText(`Score: ${score}  ·  Zone: ${zone}`, W / 2, 445);

  // Footer / branding
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = '#AA7777';
  ctx.fillText('hillrun.fun', W / 2, H - 22);

  // Rotated red "KHAPP HO GYI" stamp
  ctx.save();
  ctx.translate(478, 195);
  ctx.rotate(-0.28);
  ctx.strokeStyle = '#FF0000';
  ctx.lineWidth = 3;
  ctx.strokeRect(-72, -42, 144, 84);
  ctx.font = 'bold 30px "Arial Black", Arial, sans-serif';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeText('KHAPP', 0, -8);
  ctx.strokeText('HO GYI', 0, 26);
  ctx.fillStyle = 'rgba(255, 60, 60, 0.9)';
  ctx.fillText('KHAPP', 0, -8);
  ctx.fillText('HO GYI', 0, 26);
  ctx.restore();

  canvas.toBlob((blob) => {
    if (!blob) return;
    const file = new File([blob], 'hillrun-khatam.png', { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      navigator.share({
        files: [file],
        title: 'Hill Run — Khatam!',
        text: `${caption} — I scored ${score} in Hill Run before I khapp ho gyi! hillrun.fun`,
      }).catch(() => downloadBlob(blob, 'hillrun-khatam.png'));
    } else {
      downloadBlob(blob, 'hillrun-khatam.png');
    }
  }, 'image/png');
}
