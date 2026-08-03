# 🧩 Mosaik Puzzle – Layered Tile Matching Game

Mosaik Puzzle is a mobile-friendly layered tile-matching puzzle game built with Phaser, Vite, and TypeScript.

The project was developed around stacked tile layouts where the player clears matching pairs while managing accessibility, undo choices, hints, and periodic board rotation.

---

## 🚀 Features

### 🎮 Gameplay
- Layered tile-matching puzzle gameplay
- Click or tap matching accessible tile pairs
- Stacked layouts with visual depth and blocker logic
- Accessible tile detection based on upper layers and side clearance
- Move counter display
- Rotation countdown display
- Automatic board rotation after successful match intervals
- Undo action with move penalty
- Hint action with move penalty
- Temporary tile reveal feedback
- Match, mismatch, and board-clear states
- Stalemate detection with recovery actions
- Level completion flow with replay, next level, and menu actions

---

### 🧱 Levels & Boards
- 30 curated levels
- Easy, medium, and hard difficulty groups
- Multiple layered layout shapes
- Validated level definitions
- Tuned pair generation for reduced deadlock frequency
- Sequential level unlocking
- Saved level completion progress
- Responsive playfield layout for mobile and desktop screens

---

### 🎨 Themes & Visuals
- Japanese-inspired visual direction
- Nature tile theme
- Traditional tile theme
- Masks tile theme
- Theme-specific background artwork
- Layered tile shadows and depth offsets
- Animated tile selection and match feedback
- Ambient menu motion
- Responsive full-screen canvas layout

---

### 🔊 Audio & Feedback
- Theme ambience loops
- Tile select sound effect
- Match and mismatch sound effects
- Board rotation sound effect
- Hint reveal sound effect
- Undo rewind sound effect
- Puzzle completion sound effect
- Optional haptic feedback on supported devices

---

### 🧭 UI & Controls
- Main menu
- Level select flow
- In-game HUD
- Settings modal
- Stalemate overlay
- Level complete overlay
- Back, settings, hint, and undo icon buttons
- Touch-friendly controls for mobile browsers
- Mouse controls for desktop browsers
- Responsive safe-area aware layout

---

### ⚙️ Settings
- Music toggle
- Sound effects toggle
- Haptics toggle
- Settings saved in local storage
- Resilient defaults when storage is unavailable

---

## 🧰 Tech Stack

- Phaser
- Vite
- TypeScript
- HTML / CSS
- JavaScript
- SVG and PNG assets
- Web Audio
- Browser local storage

---

## 📱 Mobile Optimization

The game is designed for mobile web browsers while still supporting desktop mouse play.

Rendering is performance-conscious with capped mobile device pixel ratio, responsive canvas sizing, reusable scene objects, safe-area handling, and compact HUD layout for narrow screens.

Touch controls are supported through direct tile and button interaction:

- Tap accessible tiles to select matching pairs
- Tap hint to reveal an available pair
- Tap undo to restore the previous move
- Tap settings to adjust audio and haptic preferences

---

## 🎯 Project Purpose

This project was developed to build a polished mobile-first tile-matching puzzle prototype with layered board logic and Japanese-inspired presentation.

Main goals:

- Creating a replayable tile-matching puzzle experience
- Building a Phaser game with TypeScript
- Implementing layered accessibility and blocker rules
- Designing responsive puzzle layouts for mobile screens
- Supporting multiple visual themes and backgrounds
- Adding undo, hint, stalemate, and completion flows
- Building clean scene, board, tile, level, progress, settings, and asset boundaries
- Supporting touch and mouse input

---

## 🕹️ Controls

### Mouse
- Click a tile: Select tile
- Click a matching accessible tile: Clear pair
- Click hint: Reveal an available pair
- Click undo: Restore previous move
- Click settings: Open settings

### Touch
- Tap a tile: Select tile
- Tap a matching accessible tile: Clear pair
- Tap hint: Reveal an available pair
- Tap undo: Restore previous move
- Tap settings: Open settings

---

## 🛠️ Installation & Setup

Install dependencies:

```bash
npm install
```

Run the development server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

---

## 📸 Screenshots
<img width="374" height="811" alt="image" src="https://github.com/user-attachments/assets/ca22bd60-274d-4bf3-8bb6-9ef24542a5d8" />
<img width="377" height="820" alt="image" src="https://github.com/user-attachments/assets/8f0b9a65-2d04-4f7f-9b5c-ce55eebe4bd7" />
<img width="379" height="820" alt="image" src="https://github.com/user-attachments/assets/09000523-bb4c-4fbd-a833-22ef8c86dfd1" />
<img width="377" height="818" alt="image" src="https://github.com/user-attachments/assets/f478ea5d-407f-44ca-8aaa-694de5b199ff" />


---

## 👤 Developer

Muhammet Emir Yılmaz  
Full Stack Developer  

LinkedIn: https://www.linkedin.com/in/emir-y/  
GitHub: https://github.com/Emiryz-162
