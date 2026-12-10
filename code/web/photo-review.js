export function bindPhotoReview({ panel, prompt, picker, image, opacity, remove, status, map, onLayoutChange }) {
  const photos = new Map();
  const pending = new Map();
  const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  let activeShot;

  function refresh() {
    const photo = photos.get(activeShot?.id);
    image.hidden = !photo;
    if (photo) image.src = photo.url;
    else image.removeAttribute('src');
    opacity.disabled = !photo;
    remove.disabled = !photo;
    status.textContent = photo?.name ?? '';
  }

  function showShot(shot) {
    activeShot = shot;
    panel.hidden = !shot;
    map.dataset.reference = String(Boolean(shot));
    if (shot) prompt.textContent = shot.fieldCue;
    picker.value = '';
    refresh();
    onLayoutChange();
  }

  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    const id = activeShot?.id;
    if (!id || !file) return;
    if (!supportedTypes.has(file.type)) {
      status.textContent = 'Choose a JPEG, PNG, or WebP photo.';
      return;
    }

    const url = URL.createObjectURL(file);
    pending.set(id, url);
    const preview = new Image();
    preview.onload = () => {
      if (pending.get(id) !== url) {
        URL.revokeObjectURL(url);
        return;
      }
      pending.delete(id);
      const previous = photos.get(id);
      if (previous) URL.revokeObjectURL(previous.url);
      photos.set(id, { url, name: file.name });
      if (activeShot?.id === id) refresh();
    };
    preview.onerror = () => {
      URL.revokeObjectURL(url);
      if (pending.get(id) !== url) return;
      pending.delete(id);
      if (activeShot?.id === id) status.textContent = 'This photo could not be displayed.';
    };
    preview.src = url;
  });

  opacity.addEventListener('input', () => { image.style.opacity = String(Number(opacity.value) / 100); });
  remove.addEventListener('click', () => {
    const id = activeShot?.id;
    pending.delete(id);
    const photo = photos.get(id);
    if (!photo) return;
    URL.revokeObjectURL(photo.url);
    photos.delete(id);
    refresh();
  });

  return showShot;
}
