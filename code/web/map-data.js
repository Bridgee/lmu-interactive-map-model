const projectRoot = new URL('../../', import.meta.url);
const catalogURL = new URL('data/processed/westchester_layer_catalog.json?v=mobility-evidence', projectRoot);

function appendText(parent, tag, value, className) {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

function renderCatalog(catalog, content) {
  const { coordinates, layers } = catalog;
  const [longitude, latitude] = coordinates.origin_wgs84;
  const fragment = document.createDocumentFragment();
  appendText(fragment, 'p',
    `WGS84 origin ${latitude}°, ${longitude}° · local metres · elevation in ${coordinates.vertical_datum}`,
    'map-data-coordinate');
  for (const { id, title } of catalog.groups) {
    const section = document.createElement('section');
    appendText(section, 'h3', title);
    for (const layer of layers.filter(({ group }) => group === id)) {
      const details = document.createElement('details');
      appendText(details, 'summary', layer.title);
      appendText(details, 'p', layer.coverage, 'map-data-coverage');
      appendText(details, 'p', layer.description);
      for (const [label, paths] of [['Processed data', layer.data], ['Source records', layer.archive]]) {
        if (!paths.length) continue;
        appendText(details, 'p', label, 'map-data-coverage');
        const files = document.createElement('ul');
        for (const path of paths) {
          const line = document.createElement('li');
          const link = appendText(line, 'a', path.split('/').pop());
          link.href = new URL(path, projectRoot);
          link.target = '_blank';
          link.rel = 'noopener';
          files.append(line);
        }
        details.append(files);
      }
      if (layer.records.length) {
        const records = document.createElement('details');
        appendText(records, 'summary', 'Data fields');
        const fields = document.createElement('ul');
        for (const { label, file, pointer } of layer.records) {
          const field = appendText(fields, 'li', label+' ');
          appendText(field, 'code', `${file.split('/').pop()} ${pointer}`);
        }
        records.append(fields);
        details.append(records);
      }
      section.append(details);
    }
    fragment.append(section);
  }
  content.replaceChildren(fragment);
}

export function bindMapData(panel) {
  const content = panel.querySelector('#map-data-content');
  const status = panel.querySelector('#map-data-status');
  panel.querySelector('#layer-catalog-file').href = catalogURL;
  panel.querySelector('#layer-source-file').href = new URL('data/sources.csv', projectRoot);
  let catalog;
  panel.addEventListener('toggle', async () => {
    if (!panel.open || catalog || status.getAttribute('aria-busy') === 'true') return;
    status.hidden = false;
    status.textContent = 'Loading the layer catalog…';
    status.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch(catalogURL);
      if (!response.ok) throw new Error(`Layer catalog returned ${response.status}`);
      const current = await response.json();
      if (current.schema_version !== 1) throw new Error('Unsupported layer catalog');
      renderCatalog(current, content);
      catalog = current;
      status.hidden = true;
    } catch (error) {
      status.textContent = 'The layer catalog could not be opened. Close this panel to try again.';
      console.warn(error);
    } finally {
      status.removeAttribute('aria-busy');
    }
  });
  panel.hidden = false;
}
