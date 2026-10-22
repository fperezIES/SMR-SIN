// Configuración común de las diapositivas de las unidades (docs/UDN/*.slides.html).
// No se carga en las páginas de los apuntes: solo la incluyen las presentaciones.

Reveal.initialize({
  width: 1280,
  height: 720,
  margin: 0.04,
  center: false,
  controls: true,
  controlsTutorial: false,
  progress: true,
  hash: true,
  // Las flechas izquierda y derecha recorren todas las diapositivas, también las verticales
  navigationMode: 'linear',
  // Esc (u O) muestra la vista general de todas las diapositivas
  overview: true,
  slideNumber: 'c/t',
  showSlideNumber: 'all',
  transition: 'slide',
  backgroundTransition: 'fade',
  plugins: [RevealZoom, RevealMarkdown, RevealHighlight, RevealNotes]
});

// El pie muestra el título de la sección actual (data-section de la primera diapositiva de cada columna)
// y un enlace a la parte de los apuntes que resume la diapositiva (data-ref y data-ref-title)
function updateFooter(event) {
  const slide = event.currentSlide;
  const stack = slide.parentElement.closest('section') || slide;
  const first = stack.querySelector('section[data-section]') || stack;
  document.querySelector('.deck-section').textContent = first.dataset.section || '';
  const link = document.querySelector('.deck-ref');
  link.href = slide.dataset.ref || 'index.html';
  document.querySelector('.deck-ref-title').textContent = slide.dataset.refTitle || 'Apuntes de la unidad';
}

Reveal.on('ready', updateFooter);
Reveal.on('slidechanged', updateFooter);
