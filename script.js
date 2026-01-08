(() => {
  const canvas = document.getElementById("liquid-canvas");
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );
  camera.position.z = 4.2;

  const planeDistance = 2.4;

  const uniforms = {
    uTime: { value: 0 },
    uTravel: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uResolution: {
      value: new THREE.Vector2(window.innerWidth, window.innerHeight),
    },
  };

  const vertexShader = `
    precision highp float;
    uniform float uTime;
    uniform float uTravel;
    varying vec2 vUv;
    varying float vWave;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vUv = uv;
      vec3 pos = position;
      float n = fbm(uv * 3.0 + vec2(uTravel * 0.6, uTime * 0.2));
      float ripple = sin((uv.x + uv.y + uTime * 0.2) * 6.283) * 0.2;
      vWave = n + ripple;
      pos.z += (vWave - 0.4) * 0.35;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `;

  const fragmentShader = `
    precision highp float;
    uniform float uTime;
    uniform float uTravel;
    uniform vec2 uMouse;
    uniform vec2 uResolution;
    varying vec2 vUv;
    varying float vWave;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv;
      vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
      vec2 suv = (uv - 0.5) * aspect + 0.5;

      float flow = fbm(suv * 3.2 + vec2(uTravel * 0.7, uTime * 0.1));
      float swirl = sin((suv.x + suv.y + uTime * 0.35) * 7.0 + flow * 4.0) * 0.15;
      float field = flow + swirl + vWave * 0.5;

      float metal = smoothstep(0.2, 0.95, field);
      vec3 base = mix(vec3(0.02, 0.02, 0.03), vec3(0.62, 0.64, 0.68), metal);

      float dist = distance(uv, uMouse);
      float glow = smoothstep(0.5, 0.0, dist);

      vec3 holo = 0.6 + 0.4 * cos(6.283 * (field + uTime * 0.05 + uTravel * 0.02 + vec3(0.0, 0.33, 0.67)));
      vec3 color = mix(base, holo, glow * 0.75);

      color += holo * glow * 0.2;
      color += vec3(0.06, 0.08, 0.12) * (1.0 - dist);

      float vignette = smoothstep(0.9, 0.35, distance(uv, vec2(0.5)));
      color *= vignette;

      color = pow(color, vec3(0.95));
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  const geometry = new THREE.PlaneGeometry(1, 1, 220, 220);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
  });

  const plane = new THREE.Mesh(geometry, material);
  plane.position.z = camera.position.z - planeDistance;
  scene.add(plane);

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const motion = {
    travel: 0,
    target: 0,
    max: 2200,
  };

  window.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      motion.target = clamp(motion.target + event.deltaY * 0.8, 0, motion.max);
    },
    { passive: false }
  );

  const mouse = new THREE.Vector2(0.5, 0.5);
  const mouseTarget = new THREE.Vector2(0.5, 0.5);

  window.addEventListener("pointermove", (event) => {
    mouseTarget.set(
      event.clientX / window.innerWidth,
      1 - event.clientY / window.innerHeight
    );
    document.documentElement.style.setProperty("--mx", `${event.clientX}px`);
    document.documentElement.style.setProperty("--my", `${event.clientY}px`);
  });

  window.addEventListener("pointerleave", () => {
    mouseTarget.set(0.5, 0.5);
  });

  const floatWords = [...document.querySelectorAll(".float-word")].map(
    (el, index) => ({
      el,
      x: parseFloat(el.dataset.x || 0),
      y: parseFloat(el.dataset.y || 0),
      z: parseFloat(el.dataset.z || 0),
      spin: parseFloat(el.dataset.spin || 0),
      radius: parseFloat(el.dataset.radius || 0),
      offset: index * 0.9,
    })
  );

  const portals = [...document.querySelectorAll(".portal")].map(
    (el, index) => {
      const filterId = el.dataset.filter;
      const filter = filterId ? document.getElementById(filterId) : null;
      const turbulence = filter ? filter.querySelector("feTurbulence") : null;
      const displacement = filter
        ? filter.querySelector("feDisplacementMap")
        : null;
      const media = el.querySelector(".portal-media");
      if (media && filterId) {
        media.style.filter = `url(#${filterId})`;
      }

      const entry = {
        el,
        x: parseFloat(el.dataset.x || 0),
        y: parseFloat(el.dataset.y || 0),
        z: parseFloat(el.dataset.z || 0),
        spin: parseFloat(el.dataset.spin || 0),
        radius: parseFloat(el.dataset.radius || 0),
        offset: index * 1.1,
        hover: 0,
        state: {
          scale: 18,
          freq: 0.012,
        },
        turbulence,
        displacement,
      };

      if (displacement) {
        displacement.setAttribute("scale", entry.state.scale);
      }
      if (turbulence) {
        turbulence.setAttribute(
          "baseFrequency",
          `${entry.state.freq} ${entry.state.freq * 1.6}`
        );
      }

      el.addEventListener("mouseenter", () => {
        gsap.to(entry.state, {
          scale: 70,
          freq: 0.03,
          duration: 0.7,
          ease: "power3.out",
        });
        gsap.to(entry, { hover: 1, duration: 0.6, ease: "power3.out" });
      });

      el.addEventListener("mouseleave", () => {
        gsap.to(entry.state, {
          scale: 18,
          freq: 0.012,
          duration: 0.8,
          ease: "power3.out",
        });
        gsap.to(entry, { hover: 0, duration: 0.6, ease: "power3.out" });
      });

      return entry;
    }
  );

  const intro = { value: 0 };
  gsap.to(intro, { value: 1, duration: 1.6, ease: "power3.out" });
  gsap.from(".hero > *", {
    opacity: 0,
    y: 30,
    duration: 1.2,
    ease: "power3.out",
    stagger: 0.15,
    delay: 0.2,
  });

  const clock = new THREE.Clock();

  function updatePlaneScale() {
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const height = 2 * Math.tan(vFov / 2) * planeDistance;
    const width = height * camera.aspect;
    plane.scale.set(width, height, 1);
  }

  function updateUI(travel) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const minSize = Math.min(width, height);

    floatWords.forEach((item) => {
      const angle = travel * item.spin + item.offset;
      const radius = (item.radius / 100) * minSize;
      const x = (item.x / 100) * width + Math.cos(angle) * radius;
      const y = (item.y / 100) * height + Math.sin(angle) * radius;
      const z = item.z - travel * 0.85;
      const opacity = Math.max(0, 1 - Math.abs(z) / 1200) * intro.value;
      item.el.style.opacity = opacity.toFixed(3);
      item.el.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateZ(${angle * 30}deg) translate(-50%, -50%)`;
    });

    portals.forEach((item) => {
      const angle = travel * item.spin + item.offset;
      const radius = (item.radius / 100) * minSize;
      const x = (item.x / 100) * width + Math.cos(angle) * radius;
      const y = (item.y / 100) * height + Math.sin(angle) * radius;
      const z = item.z - travel * 0.95;
      const tilt = Math.sin(angle) * 6;
      const scale = 1 + item.hover * 0.06;
      const opacity = Math.max(0.15, 1 - Math.abs(z) / 1400) * intro.value;
      item.el.style.opacity = opacity.toFixed(3);
      item.el.style.setProperty("--hover", item.hover.toFixed(2));
      item.el.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateX(${tilt}deg) rotateZ(${angle * 10}deg) scale(${scale}) translate(-50%, -50%)`;
    });
  }

  function updatePortals(time) {
    portals.forEach((item, index) => {
      if (!item.turbulence || !item.displacement) return;
      const wobble = 0.004 * Math.sin(time * 0.6 + index * 1.7);
      const freq = Math.max(0.004, item.state.freq + wobble);
      item.turbulence.setAttribute("baseFrequency", `${freq} ${freq * 1.6}`);
      item.displacement.setAttribute("scale", item.state.scale);
    });
  }

  function animate() {
    const time = clock.getElapsedTime();
    uniforms.uTime.value = time;

    motion.travel += (motion.target - motion.travel) * 0.08;
    uniforms.uTravel.value = motion.travel * 0.0015;

    camera.position.z = 4.2 + motion.travel * 0.002;
    plane.position.z = camera.position.z - planeDistance;

    mouse.lerp(mouseTarget, 0.08);
    uniforms.uMouse.value.copy(mouse);

    updateUI(motion.travel);
    updatePortals(time);

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  function onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    uniforms.uResolution.value.set(width, height);
    updatePlaneScale();
    updateUI(motion.travel);
  }

  window.addEventListener("resize", onResize);

  updatePlaneScale();
  updateUI(0);
  animate();
})();
