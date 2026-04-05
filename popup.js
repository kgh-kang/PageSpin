let currentAngle = 0;
let flipped = false;
let isDragging = false;

const dial = document.getElementById('dial');
const dialFill = document.getElementById('dialFill');
const dialValue = document.getElementById('dialValue');
const angleInput = document.getElementById('angleInput');
const slider = document.getElementById('slider');
const resetBtn = document.getElementById('resetBtn');
const flipBtn = document.getElementById('flipBtn');

function updateUI(angle) {
  currentAngle = angle;
  dialValue.textContent = `${Math.round(angle)}°`;
  angleInput.value = Math.round(angle);
  slider.value = Math.max(0, Math.min(360, angle));

  const normalizedAngle = ((angle % 360) + 360) % 360;
  const fillDeg = normalizedAngle === 0 && angle !== 0 ? 360 : normalizedAngle;
  dialFill.style.background = fillDeg === 0
    ? '#e8e8ed'
    : `conic-gradient(from 0deg, #007aff 0deg, #007aff ${fillDeg}deg, transparent ${fillDeg}deg)`;
}

function applyRotation() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: (angle, isFlipped) => {
        const id = '__rotate_ext_wrapper';
        let wrapper = document.getElementById(id);

        // 초기화 (0도, 반전 없음) → wrapper 제거하고 원래대로
        if (angle === 0 && !isFlipped) {
          if (wrapper) {
            while (wrapper.firstChild) {
              document.body.appendChild(wrapper.firstChild);
            }
            wrapper.remove();
            document.body.style.margin = '';
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
          }
          return;
        }

        // wrapper가 없으면 생성: body 내용을 전부 감싸기
        if (!wrapper) {
          wrapper = document.createElement('div');
          wrapper.id = id;
          wrapper.style.position = 'fixed';
          wrapper.style.top = '0';
          wrapper.style.left = '0';
          wrapper.style.width = '100vw';
          wrapper.style.height = '100vh';
          wrapper.style.overflow = 'auto';
          wrapper.style.zIndex = '2147483647';
          wrapper.style.background = getComputedStyle(document.body).backgroundColor || '#fff';

          while (document.body.firstChild) {
            wrapper.appendChild(document.body.firstChild);
          }
          document.body.appendChild(wrapper);
          document.body.style.margin = '0';
          document.body.style.overflow = 'hidden';
          document.documentElement.style.overflow = 'hidden';
        }

        const scaleX = isFlipped ? -1 : 1;
        wrapper.style.transform = `rotate(${angle}deg) scaleX(${scaleX})`;
        wrapper.style.transformOrigin = '50% 50%';
        wrapper.style.transition = 'transform 0.3s ease';
      },
      args: [currentAngle, flipped]
    });
  });
}

function setAngle(angle) {
  updateUI(angle);
  applyRotation();
}

// Dial drag rotation
dial.addEventListener('mousedown', (e) => {
  isDragging = true;
  e.preventDefault();
});

document.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  const rect = dial.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let angle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI) + 90;
  angle = ((angle % 360) + 360) % 360;
  setAngle(Math.round(angle));
});

document.addEventListener('mouseup', () => {
  isDragging = false;
});

// Input
angleInput.addEventListener('input', () => {
  const val = parseFloat(angleInput.value);
  if (!isNaN(val)) setAngle(val);
});

// Slider
slider.addEventListener('input', () => {
  setAngle(parseFloat(slider.value));
});

// Reset
resetBtn.addEventListener('click', () => {
  flipped = false;
  setAngle(0);
});

// Flip
flipBtn.addEventListener('click', () => {
  flipped = !flipped;
  applyRotation();
});

// Quick angle buttons
document.querySelectorAll('.quick-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    setAngle(parseInt(btn.dataset.angle));
  });
});

// Init — 페이지에서 실제 상태를 읽어와서 UI에 반영
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (!tabs[0]) return;
  chrome.scripting.executeScript({
    target: { tabId: tabs[0].id },
    func: () => {
      const wrapper = document.getElementById('__rotate_ext_wrapper');
      if (!wrapper) return { angle: 0, flipped: false };
      const transform = wrapper.style.transform || '';
      const rotateMatch = transform.match(/rotate\(([-\d.]+)deg\)/);
      const scaleMatch = transform.match(/scaleX\(([-\d.]+)\)/);
      return {
        angle: rotateMatch ? parseFloat(rotateMatch[1]) : 0,
        flipped: scaleMatch ? parseFloat(scaleMatch[1]) < 0 : false
      };
    }
  }, (results) => {
    const state = results && results[0] && results[0].result;
    if (state && (state.angle !== 0 || state.flipped)) {
      flipped = state.flipped;
      updateUI(((state.angle % 360) + 360) % 360);
    } else {
      updateUI(0);
    }
  });
});
