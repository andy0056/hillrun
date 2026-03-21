# Hill Run — Tech Stack

## Recommended stack
### Frontend/game framework
- Phaser.js

## Why Phaser
- strong for 2D browser games
- easy endless-runner structure
- works well for web deployment
- good ecosystem and examples
- fast to prototype

## App shell options
- plain Vite + Phaser
or
- Next.js wrapper with client-side Phaser game

### Recommendation
Use:
- Vite + Phaser
for the cleanest game-first setup

If you want it inside an existing broader site later, wrap or embed it.

## Deployment
- Vercel works fine for static web deployment
- Netlify also fine

## Assets
Keep assets lightweight:
- 2D sprites
- flat backgrounds
- simple animation frames
- compressed image/audio files

## Performance target
- quick load on mobile browsers
- avoid heavy large sprite sheets in v1
