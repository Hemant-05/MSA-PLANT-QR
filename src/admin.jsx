import React, { useEffect, useState } from 'react';
import { api, imageSource, json, media } from './api.js';
import { importPlants, prepareImport, readStoredPlantNames, saveStoredPlantNames } from './bulk-import.js';
import { carouselLabels } from '../shared/carousels.js';
import { announcementLines, announcementMaxLength, heroImageSlots, heroImageMaxBytes } from '../shared/site-settings.js';

const sections = {
  plants: 'Plant collection',
  import: 'Bulk import',
  site: 'Website content',
  gallery: 'Carousels',
};

function ImportPhoto({ photo, name }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const previewUrl = URL.createObjectURL(photo);
    setUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [photo]);
  return url && <img className="import-photo" src={url} alt={'Display photo for ' + name} loading="lazy" />;
}

function SiteHeroImageForm({ slot, settings, busy, run }) {
  const { field, label, description, defaultSrc } = heroImageSlots[slot];
  const currentKey = settings[field];
  const formRef = React.useRef(null);
  const [selected, setSelected] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  useEffect(() => {
    if (!selected) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(selected);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selected]);
  const tooLarge = selected && selected.size > heroImageMaxBytes;
  const endpoint = '/admin/site/images/' + slot;
  const clearSelection = () => { formRef.current?.reset(); setSelected(null); };
  const currentSrc = currentKey ? imageSource(currentKey, [640]).src : defaultSrc;

  return (
    <form className="site-image-form" ref={formRef} onSubmit={event => {
      event.preventDefault();
      if (!selected || tooLarge) return;
      const body = new FormData(event.currentTarget);
      run(() => api(endpoint, { method: 'PUT', body }), { message: label + ' updated.', onSuccess: clearSelection });
    }}>
      <h3>{label}</h3>
      <p>{description}</p>
      <figure>
        <img src={previewUrl || currentSrc} alt={label + (previewUrl ? ' new image preview' : ' current image')} />
        <figcaption>{previewUrl ? 'New image preview' : currentKey ? 'Current custom image' : 'Default image'}</figcaption>
      </figure>
      <label>Choose {label.toLowerCase()}
        <input name="file" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" required disabled={busy}
          onChange={event => setSelected(event.target.files?.[0] || null)} />
        <small>JPG, PNG or WebP, up to 15 MB. A landscape image is recommended.</small>
      </label>
      {tooLarge && <p role="alert" className="notice">Choose an image of 15 MB or smaller.</p>}
      <div className="admin-actions">
        <button disabled={busy || !selected || Boolean(tooLarge)}>Save image</button>
        <button type="button" className="outline" disabled={busy || !currentKey} onClick={() => run(() => api(endpoint, { method: 'DELETE' }), {
          message: label + ' restored to default.', onSuccess: clearSelection,
        })}>Restore default</button>
      </div>
    </form>
  );
}

function PlantForm({ plant, submit, close, busy }) {
  const form = React.useRef(null);
  const [reading, setReading] = useState(false);
  const [pdfStatus, setPdfStatus] = useState('');

  async function readPdf() {
    const fields = form.current.elements;
    const file = fields.pdf.files[0];
    if (!file) { setPdfStatus('Choose a plant PDF first.'); return; }
    setReading(true);
    setPdfStatus('');
    try {
      const { extractPlantPdf } = await import('./plant-pdf.js');
      const { code, name, hindi_name, botanical_name, family, photo } = await extractPlantPdf(file);
      for (const [field, value] of Object.entries({ code, name, hindi_name, botanical_name, family })) {
        if (value) fields[field].value = value;
      }
      const transfer = new DataTransfer();
      transfer.items.add(new File([photo], code + '.jpg', { type: 'image/jpeg' }));
      fields.image.files = transfer.files;
      setPdfStatus('PDF details loaded. Review the names, family and image before saving.');
    } catch (error) {
      setPdfStatus(error.message);
    } finally {
      setReading(false);
    }
  }

  return (
    <form ref={form} id="plant-form" onSubmit={reading ? event => event.preventDefault() : submit(data => api('/admin/plants' + (plant ? '/' + plant.id : ''), {
      method: plant ? 'PUT' : 'POST', body: data,
    }), { message: plant ? 'Plant updated.' : 'Plant added.', onSuccess: close })}>
      <h2>{plant ? 'Edit ' + plant.code : 'Add a plant'}</h2>
      <div className="form-grid">
        <label>Plant ID<input name="code" defaultValue={plant?.code} placeholder="MB001" maxLength={40} pattern="[A-Za-z0-9_\-]{1,40}" required />
          {plant && <small>Editing the ID keeps the printed QR link.</small>}
        </label>
        <label>English name<input name="name" defaultValue={plant?.name} maxLength={255} required /></label>
        <label>Hindi name<input name="hindi_name" lang="hi" defaultValue={plant?.hindi_name || ''} maxLength={255} /></label>
        <label>Botanical name<input name="botanical_name" defaultValue={plant?.botanical_name || ''} maxLength={255} /></label>
        <label>Plant family<input name="family" defaultValue={plant?.family || ''} maxLength={255} placeholder="e.g. Verbenaceae" /><small>Optional plant information.</small></label>
        <label>{plant ? 'Replace photo (optional)' : 'Plant photo'}
          <input name="image" type="file" accept="image/jpeg,image/png,image/webp" required={!plant} />
          <small>JPG, PNG or WebP</small>
        </label>
        <label>{plant ? 'Replace PDF (optional)' : 'Plant guide PDF'}
          <input name="pdf" type="file" accept="application/pdf,.pdf" required={!plant} />
          {plant && <small>Leave blank to keep the current PDF. Replacing it keeps the same QR link.</small>}
        </label>
        <label>Featured on Home<select name="featured" defaultValue={String(!!plant?.featured)}>
          <option value="false">No</option><option value="true">Yes</option>
        </select></label>
        {plant && <label>Visibility<select name="active" defaultValue={String(!!plant.active)}>
          <option value="true">Published</option><option value="false">Archived</option>
        </select></label>}
      </div>
      {pdfStatus && <p role="status">{pdfStatus}</p>}
      <div className="admin-actions">
        <button className="outline" type="button" disabled={busy || reading} onClick={readPdf}>{reading ? 'Reading PDF…' : 'Fill from PDF'}</button>
        <button disabled={busy || reading}>{busy ? 'Saving…' : 'Save plant'}</button>
        <button className="outline" type="button" disabled={busy || reading} onClick={close}>Cancel</button>
      </div>
    </form>
  );
}

function PlantTable({ rows, edit, busy, error, onDelete, onRare }) {
  const [search, setSearch] = useState('');
  const [rarity, setRarity] = useState('all');
  const [selected, setSelected] = useState(new Set());
  const [pending, setPending] = useState(null);
  const [confirmation, setConfirmation] = useState('');
  const deletionDialog = React.useRef(null);
  const filter = search.trim().toLowerCase();
  const matches = rows.filter(plant => (rarity === 'all' || Boolean(plant.rare) === (rarity === 'rare')) &&
    [plant.code, plant.name, plant.hindi_name, plant.botanical_name, plant.family].join(' ').toLowerCase().includes(filter));
  const selectedIds = rows.map(plant => String(plant.id)).filter(id => selected.has(id));
  const allVisible = matches.length > 0 && matches.every(plant => selected.has(String(plant.id)));
  const someVisible = matches.some(plant => selected.has(String(plant.id)));

  useEffect(() => {
    if (pending) deletionDialog.current?.showModal();
  }, [pending]);

  function toggle(ids, checked) {
    setSelected(previous => {
      const next = new Set(previous);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function confirmDelete(request, description) {
    setPending({ request, description });
    setConfirmation('');
  }

  return (
    <>
      <div className="plant-admin-filters">
        <label className="search">Search plant records<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label>Species tag<select value={rarity} onChange={event => setRarity(event.target.value)}>
          <option value="all">All plants</option><option value="rare">Rare species</option><option value="regular">Not marked rare</option>
        </select></label>
      </div>
      {rows.length > 0 && (
        <div className="admin-actions plant-rare-actions">
          <button type="button" disabled={busy || !selectedIds.length} onClick={() => onRare(selectedIds, true)}>
            Mark selected as rare{selectedIds.length ? ' (' + selectedIds.length + ')' : ''}
          </button>
          <button type="button" className="outline" disabled={busy || !selectedIds.length} onClick={() => onRare(selectedIds, false)}>Remove rare tags from selected</button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="admin-actions plant-delete-actions">
          <button type="button" className="danger-outline" disabled={busy || !selectedIds.length}
            onClick={() => confirmDelete({ scope: 'selected', ids: selectedIds }, selectedIds.length + ' selected plants')}>
            Delete selected{selectedIds.length ? ' (' + selectedIds.length + ')' : ''}
          </button>
          <button type="button" className="danger-outline" disabled={busy} onClick={() => {
            const throughId = rows.reduce((max, plant) => BigInt(plant.id) > max ? BigInt(plant.id) : max, 0n).toString();
            confirmDelete({ scope: 'all', throughId }, 'all ' + rows.length + ' plant records');
          }}>Delete all plants</button>
        </div>
      )}
      {pending && (
        <dialog ref={deletionDialog} className="plant-delete-confirm" aria-labelledby="plant-delete-title"
          onClose={() => setPending(null)} onCancel={event => { if (busy) event.preventDefault(); }}>
          <h2 id="plant-delete-title">Delete {pending.description}?</h2>
          <p>This permanently removes the records. Their printed QR links will stop opening the guides.</p>
          {error && <p className="error" role="alert">{error}</p>}
          {pending.request.scope === 'all' && (
            <label>Type DELETE ALL to confirm
              <input value={confirmation} disabled={busy} onChange={event => setConfirmation(event.target.value)} autoComplete="off" />
            </label>
          )}
          <div className="admin-actions">
            <button type="button" className="outline" disabled={busy} autoFocus onClick={() => deletionDialog.current?.close()}>Cancel</button>
            <button type="button" className="danger-button"
              disabled={busy || (pending.request.scope === 'all' && confirmation !== 'DELETE ALL')}
              onClick={() => onDelete({ ...pending.request, confirmation }, () => {
                setPending(null);
                if (pending.request.scope === 'all') setSelected(new Set());
                else toggle(pending.request.ids, false);
              })}>Confirm deletion</button>
          </div>
        </dialog>
      )}
      {matches.length === 0 ? <p>{filter || rarity !== 'all' ? 'No matching records.' : 'Add a plant to create its QR label.'}</p> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th scope="col"><input type="checkbox" aria-label="Select all visible plants" checked={allVisible} disabled={busy}
              ref={input => { if (input) input.indeterminate = someVisible && !allVisible; }}
              onChange={event => toggle(matches.map(plant => String(plant.id)), event.target.checked)} /></th>
              <th scope="col">ID</th><th scope="col">Name</th><th scope="col">Family</th><th scope="col">Rare species</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {matches.map(plant => (
                <tr key={plant.id}>
                  <td><input type="checkbox" aria-label={'Select ' + plant.code} checked={selected.has(String(plant.id))}
                    disabled={busy} onChange={event => toggle([String(plant.id)], event.target.checked)} /></td>
                  <td>{plant.code}</td><td>{plant.name}{plant.hindi_name && <div lang="hi">{plant.hindi_name}</div>}{plant.botanical_name && <i>{plant.botanical_name}</i>}</td>
                  <td>{plant.family || <small>Not specified</small>}</td>
                  <td><button type="button" className={'rare-toggle' + (plant.rare ? ' is-rare' : '')}
                    disabled={busy} aria-pressed={Boolean(plant.rare)}
                    aria-label={'Rare species tag for ' + plant.code}
                    title={plant.rare ? 'Remove rare species tag' : 'Mark as rare species'}
                    onClick={() => onRare([String(plant.id)], !plant.rare)}>
                    {plant.rare ? 'Rare ✓' : 'Mark rare'}
                  </button></td>
                  <td><span className={'plant-status' + (plant.active ? ' published' : '')}>{plant.active ? 'Published' : 'Archived'}</span></td>
                  <td className="table-actions">
                    <button disabled={busy} onClick={() => edit(plant)}>Edit</button>
                    <button type="button" className="danger-outline" disabled={busy}
                      onClick={() => confirmDelete({ scope: 'selected', ids: [String(plant.id)] }, plant.code)}>Delete</button>
                    <a href={'/api/admin/qr/' + plant.id}>Download SVG</a>
                    <a href={'/api/admin/qr/' + plant.id + '/pdf'}>Download QR PDF</a>
                    {plant.active && <a href={'/p/' + plant.token} target="_blank" rel="noreferrer">Preview guide ↗</a>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function Admin({ brand }) {
  const [rows, setRows] = useState(null);
  const [site, setSite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState('plants');
  const [carousel, setCarousel] = useState('home');
  const [editor, setEditor] = useState(null);
  const [importProgress, setImportProgress] = useState('');
  const [importReview, setImportReview] = useState(null);
  const [nameReview, setNameReview] = useState(null);
  const [nameProgress, setNameProgress] = useState('');

  async function refresh({ initial = false } = {}) {
    try {
      setRows(await api('/admin/plants'));
    } catch (failure) {
      if (failure.status === 401) {
        setRows(null);
        setSite(null);
        setEditor(null);
        if (!initial) setError('Your session has ended. Please sign in again.');
      } else {
        setError(failure.message);
      }
      return;
    } finally {
      setLoading(false);
    }
    try {
      setSite(await api('/site'));
    } catch (failure) {
      setError(failure.message);
    }
  }

  useEffect(() => {
    document.title = 'Garden administration | Mahashakti Ayurved Botanical Garden';
    refresh({ initial: true });
  }, []);

  async function run(action, { message, onSuccess, reload = true } = {}) {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const result = await action();
      onSuccess?.(result);
      if (message) setStatus(typeof message === 'function' ? message(result) : message);
      if (reload) await refresh();
    } catch (failure) {
      if (failure.status === 401 && rows) {
        setRows(null);
        setSite(null);
        setEditor(null);
        setError('Your session has ended. Please sign in again.');
      } else {
        setError(failure.message);
      }
    } finally {
      setBusy(false);
    }
  }

  const submit = (action, options) => event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    run(() => action(data), options);
  };

  function openEditor(plant) {
    setEditor({ plant });
    setError('');
    setStatus('');
    requestAnimationFrame(() => {
      const form = document.getElementById('plant-form');
      form?.scrollIntoView({ block: 'start' });
      form?.querySelector(plant ? '[name=name]' : '[name=code]')?.focus({ preventScroll: true });
    });
  }

  function downloadImportReport(report) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'import-report.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function changeReview(setReview, index, field, value) {
    setReview(review => ({
      ...review,
      entries: review.entries.map((entry, position) => position === index
        ? { ...entry, row: { ...entry.row, [field]: value } }
        : entry),
    }));
  }

  if (!rows) {
    return (
      <main className="login">
        {brand}
        <h1>Admin sign in</h1>
        {loading ? <p role="status">Checking your session…</p> : (
          <form onSubmit={submit(data => api('/login', json('POST', Object.fromEntries(data))))}>
            <label>Username<input name="username" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    );
  }

  return (
    <>
      <header className="admin-header">{brand}<button disabled={busy} onClick={() => run(
        () => api('/logout', { method: 'POST' }), { reload: false, onSuccess: () => location.reload() },
      )}>Sign out</button></header>
      <main className="admin">
        <aside aria-label="Admin sections">
          {Object.entries(sections).map(([key, title]) => (
            <button key={key} aria-pressed={tab === key} className={tab === key ? 'selected' : ''} disabled={busy}
              onClick={() => { setTab(key); setEditor(null); setStatus(''); setError(''); if (key !== 'import') setImportReview(null); }}>{title}</button>
          ))}
          <a className="btn outline" href="/api/admin/export?format=pdf">Export QR labels PDF (ZIP)</a>
          <a className="btn outline" href="/api/admin/export?format=svg">Export QR labels SVG (ZIP)</a>
        </aside>
        <section>
          <h1>{sections[tab]}</h1>
          {error && <p className="error" role="alert">{error}</p>}
          {status && <p className="success" role="status">{status}</p>}
          {tab === 'plants' && (
            <>
              <div className="admin-toolbar">
                <p>{rows.length} records · {rows.filter(plant => plant.active).length} published</p>
                {!editor && <button disabled={busy} onClick={() => openEditor(null)}>Add a plant</button>}
              </div>
              {editor && <PlantForm key={editor.plant?.id || 'new'} plant={editor.plant} submit={submit} close={() => setEditor(null)} busy={busy} />}
              <p>Mark rare species to display them first in the public plant collection. QR labels and scan links stay unchanged.</p>
              <PlantTable rows={rows} busy={busy} error={error} edit={openEditor}
                onRare={(ids, rare) => run(() => api('/admin/plants/rare', json('POST', { ids, rare })), {
                  message: rare ? 'Rare species tag applied. Published rare plants appear first in the collection.' : 'Rare species tag removed.',
                })}
                onDelete={(request, done) => run(
                () => api('/admin/plants/delete', json('POST', request)),
                {
                  onSuccess: () => { setEditor(null); setNameReview(null); done(); },
                  message: ({ deleted }) => deleted === 1 ? '1 plant deleted.' : deleted + ' plants deleted.',
                },
              )} />
            </>
          )}
          {tab === 'import' && (
            <>
              <form onSubmit={submit(async () => {
                setNameReview(null);
                try {
                  const entries = await readStoredPlantNames(rows.filter(plant => !plant.hindi_name || !plant.botanical_name || !plant.family),
                    (current, total) => setNameProgress('Reading stored PDF ' + current + ' of ' + total + '.'));
                  return { entries };
                } finally {
                  setNameProgress('');
                }
              }, { onSuccess: setNameReview, reload: false })}>
                <h2>Fill missing plant details from stored PDFs</h2>
                <p>Read the saved guides and review proposed Hindi names, botanical names and families before saving. Family is detected only when explicitly listed.</p>
                {nameProgress && <p role="status">{nameProgress}</p>}
                <button disabled={busy || !rows.some(plant => !plant.hindi_name || !plant.botanical_name || !plant.family)}>Read stored PDFs</button>
              </form>
              {nameReview && <form onSubmit={submit(() => saveStoredPlantNames(nameReview.entries), {
                onSuccess: () => setNameReview(null),
                message: results => {
                  const updated = results.filter(result => result.status === 'updated').length;
                  return updated + (updated === 1 ? ' plant updated.' : ' plants updated.');
                },
              })}>
                <h2>Review details from stored PDFs</h2>
                <div className="tablewrap import-review"><table>
                  <thead><tr><th scope="col">Plant</th><th scope="col">Hindi name</th><th scope="col">Botanical name</th><th scope="col">Family</th><th scope="col">Source</th></tr></thead>
                  <tbody>{nameReview.entries.map(({ row, existingHindi, existingBotanical, existingFamily, warning }, index) => (
                    <tr key={row.id}>
                      <td>{row.code}<br />{row.name}</td>
                      <td><input lang="hi" aria-label={'Hindi name for ' + row.code} value={existingHindi || row.hindi_name}
                        maxLength={255} disabled={busy || Boolean(existingHindi)} onChange={event => changeReview(setNameReview, index, 'hindi_name', event.target.value)} /></td>
                      <td><input aria-label={'Botanical name for ' + row.code} value={existingBotanical || row.botanical_name}
                        maxLength={255} disabled={busy || Boolean(existingBotanical)} onChange={event => changeReview(setNameReview, index, 'botanical_name', event.target.value)} /></td>
                      <td><input aria-label={'Family for ' + row.code} value={existingFamily || row.family}
                        maxLength={255} disabled={busy || Boolean(existingFamily)} onChange={event => changeReview(setNameReview, index, 'family', event.target.value)} /></td>
                      <td><a href={'/api/admin/plants/' + row.id + '/pdf'} target="_blank" rel="noreferrer">Open PDF</a>{warning && <p>{warning}</p>}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
                <button disabled={busy || !nameReview.entries.some(({ row }) => row.hindi_name.trim() || row.botanical_name.trim() || row.family.trim())}>Save reviewed details</button>
              </form>}
              <form onChange={() => setImportReview(null)} onSubmit={submit(async data => {
                setImportProgress('Opening the selected files…');
                try {
                  return await prepareImport(data, (current, total) => setImportProgress('Reading PDF ' + current + ' of ' + total + '…'));
                } finally {
                  setImportProgress('');
                }
              }, { onSuccess: setImportReview, reload: false })}>
                <p>Upload plant PDFs or a ZIP of PDFs. Page two supplies the ID, English, Hindi and botanical names, and the first gallery photo. Family is read from the guide when available.</p>
                <div className="form-grid">
                  <label>PDFs ZIP<input type="file" name="pdfZip" accept=".zip" disabled={busy} /></label>
                  <label>Individual PDFs<input type="file" name="files" accept=".pdf" multiple disabled={busy} /></label>
                </div>
                <details>
                  <summary>Import with separate photos instead</summary>
                  <div className="form-grid">
                    <label>Photos ZIP<input type="file" name="imageZip" accept=".zip" disabled={busy} /></label>
                    <label>Individual photos<input type="file" name="files" accept=".jpg,.jpeg,.png,.webp" multiple disabled={busy} /></label>
                  </div>
                  <label>CSV file (optional)<input type="file" name="csv" accept=".csv,text/csv" disabled={busy} /></label>
                  <p>Use CSV filenames to override automatic matching. <a href={'data:text/csv;charset=utf-8,' + encodeURIComponent('code,name,botanical_name,family,image,pdf\r\nMB015,Fiddle-leaf fig,Ficus lyrata,Moraceae,,\r\n')} download="plant-import-template.csv">Download sample CSV</a></p>
                </details>
                {importProgress && !importReview && <p role="status">{importProgress}</p>}
                <button disabled={busy}>Review plants</button>
              </form>
              {importReview && <form onSubmit={submit(async () => {
                try {
                  return await importPlants(importReview, (processed, total) => setImportProgress(processed + ' of ' + total + ' rows checked. Uploading next batch…'));
                } finally {
                  setImportProgress('');
                }
              }, {
                onSuccess: downloadImportReport,
                message: report => report.filter(row => row.status === 'imported').length + ' of ' + report.length + ' rows imported. See the downloaded report for details.',
              })}>
                <h2>Review plant details</h2>
                <p>Review the names and family against each PDF. Existing plant IDs are skipped.</p>
                <div className="tablewrap import-review">
                  <table>
                    <thead><tr><th scope="col">Plant ID</th><th scope="col">English name</th><th scope="col">Hindi name</th><th scope="col">Botanical name</th><th scope="col">Family</th><th scope="col">Files and preview</th></tr></thead>
                    <tbody>
                      {importReview.entries.map(({ row, status, preview }, index) => (
                        <tr key={index}>
                          <td>{row.code}</td>
                          {Object.entries({ name: 'English', hindi_name: 'Hindi', botanical_name: 'Botanical', family: 'Family' }).map(([field, label]) => (
                            <td key={field}><input aria-label={label + (field === 'family' ? ' for ' : ' name for ') + row.code} value={row[field] || ''} disabled={busy || Boolean(status)}
                              lang={field === 'hindi_name' ? 'hi' : undefined} required={field === 'name'} maxLength={255}
                              onChange={event => changeReview(setImportReview, index, field, event.target.value)} /></td>
                          ))}
                          <td>
                            {preview && <ImportPhoto photo={preview} name={row.name} />}
                            {!preview && !status && <span>{row.image}</span>}
                            {row.pdf && <span>{row.pdf}</span>}
                            {status && <span>{status}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {importReview.skipped.length > 0 && <details>
                  <summary>{importReview.skipped.length} PDFs with unreadable filenames</summary>
                  <ul>{importReview.skipped.map(item => <li key={item.filename}>{item.filename}</li>)}</ul>
                </details>}
                {importProgress && <p role="status">{importProgress}</p>}
                <button disabled={busy || !importReview.entries.some(entry => !entry.status)}>{busy ? 'Importing…' : 'Import plants'}</button>
              </form>}
            </>
          )}
          {tab === 'site' && (site?.settings ? (
            <>
            <form onSubmit={submit(data => api('/admin/site', json('PUT', Object.fromEntries(data))), { message: 'Website content saved.' })}>
              <label>Browser tab title<input name="title" maxLength={255} defaultValue={site.settings.title === 'Herbal Garden' ? 'Botanical Garden' : site.settings.title} required /></label>
              <label>Top announcement banner<textarea name="banner_text" rows={4} maxLength={announcementMaxLength} defaultValue={announcementLines(site.settings.banner_text).join('\n')} /><small>Enter one tagline per line. Each appears as a separate item in the moving banner. Leave empty to hide it (up to {announcementMaxLength} characters in total).</small></label>
              <label>Homepage introduction<textarea name="intro" defaultValue={site.settings.intro} /></label>
              <label>About the garden<textarea name="about" rows="8" defaultValue={site.settings.about === 'Our company information will be updated soon.' ? '' : site.settings.about} /></label>
              <button disabled={busy}>Save website content</button>
            </form>
            <div className="site-image-manager">
              <h2>Hero images</h2>
              <div className="site-image-grid">
                {Object.keys(heroImageSlots).map(slot => <SiteHeroImageForm key={slot} slot={slot} settings={site.settings} busy={busy} run={run} />)}
              </div>
            </div>
            </>
          ) : <button disabled={busy} onClick={() => run(() => refresh(), { reload: false })}>Retry loading site settings</button>)}
          {tab === 'gallery' && (site?.carousels ? (
            <>
              <label>Carousel<select value={carousel} disabled={busy} onChange={event => setCarousel(event.target.value)}>
                {Object.entries(carouselLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              <form key={carousel} onSubmit={event => {
                const form = event.currentTarget;
                submit(data => api('/admin/gallery/' + carousel, { method: 'POST', body: data }), {
                  message: 'Media uploaded to ' + carouselLabels[carousel] + '.', onSuccess: () => form.reset(),
                })(event);
              }}>
                {carousel !== 'blog' && (
                  <label>Media type<select name="kind"><option value="image">Image (including GIF)</option><option value="video">Video (MP4)</option></select></label>
                )}
                <label>{carousel === 'blog' ? 'Image file' : 'Media file'}
                  <input name="file" type="file" accept={carousel === 'blog' ? 'image/jpeg,image/png,image/webp,image/gif,.gif' : 'image/jpeg,image/png,image/webp,image/gif,.gif,video/mp4'} required />
                </label>
                <label>Caption<input name="caption" maxLength={255} /></label>
                <button disabled={busy}>{busy ? 'Uploading…' : 'Upload media'}</button>
              </form>
              {carousel === 'home' ? <p>Home carousel displays uploaded media alongside featured plant photos automatically.</p>
                : site.carousels[carousel].length === 0 && <p>Upload media to show this carousel on About Us.</p>}
              {site.carousels[carousel].map(item => (
                <div className="mediaitem" key={item.id}>
                  {item.kind === 'image' ? <img src={media(item.file_key)} alt="" loading="lazy" /> : <video src={media(item.file_key)} controls preload="metadata" />}
                  <span>{item.caption || (item.kind === 'image' ? (/\.gif$/i.test(item.file_key) ? 'GIF' : 'Image') : 'Video')}</span>
                  <button className="outline" disabled={busy} onClick={() => run(() => api('/admin/gallery/' + carousel + '/' + item.id, { method: 'DELETE' }), {
                    message: 'Media removed from ' + carouselLabels[carousel] + '.',
                  })}>Remove</button>
                </div>
              ))}
            </>
          ) : <button disabled={busy} onClick={() => run(() => refresh(), { reload: false })}>Retry loading carousels</button>)}
        </section>
      </main>
    </>
  );
}
