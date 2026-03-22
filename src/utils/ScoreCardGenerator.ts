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

function downloadBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hillrun-score.png';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
