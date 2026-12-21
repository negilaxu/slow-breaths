# Slow Breaths

A minimalist, full-screen breathing exercise with responsive layouts and an animated WebGL canvas.

**Inhale deeply. Exhale softly.**

## Overview

Slow Breaths presents a calm visual rhythm for guided breathing. The interface combines CSS variable-font animations with a custom GLSL shader and a displacement texture to create a soft, continuously evolving color field.

> The project is intentionally dependency-free: it runs directly in the browser with no build process or package installation.

## Features

- Guided inhale and exhale prompts
- Smooth WebGL color and displacement effects
- Responsive desktop and mobile layouts
- Custom variable-font typography
- Reduced-motion support
- Lightweight static implementation

## Project Structure

```text
slow-breaths/
├── assets/
│   ├── displacement.jpg        # Shader displacement texture
│   ├── favicon.svg             # Wind-inspired icon
│   ├── License_OFL.txt         # Sprat font license
│   └── sprat.woff2             # Sprat variable font
├── js/
│   ├── canvas.js               # Canvas initialization
│   ├── frag.js                 # GLSL fragment shader
│   ├── glslCanvas-LICENSE.txt  # GlslCanvas license
│   └── glslcanvas.min.js       # GlslCanvas runtime
├── index.html                  # Page markup
├── style.css                   # Styles and animations
└── README.md
```

## Getting Started

### Prerequisites

- A modern browser with WebGL support
- Python 3 or another local static-file server

### Run Locally

From the project directory, start a local server:

```bash
python3 -m http.server 4173
```

Open **http://localhost:4173** in a browser.

Serving the project over HTTP is recommended because the page loads local image and font assets.

## Credits

- [GlslCanvas](https://github.com/patriciogonzalezvivo/glslCanvas) by Patricio Gonzalez Vivo — MIT License
- [Sprat](https://github.com/EthanNakache/Sprat-type) by Ethan Nakache — SIL Open Font License 1.1
