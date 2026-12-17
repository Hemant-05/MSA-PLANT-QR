import React, { useEffect, useState } from 'react';
import { api, json, media } from './api.js';
import { importPlants, prepareImport } from './bulk-import.js';

const sections = {
  plants: 'Plant collection',
  import: 'Bulk import',
  site: 'Website content',
  gallery: 'Gallery media',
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

function PlantForm({ plant, submit, close, busy }) {
  return (
    <form id="plant-form" onSubmit={submit(data => api('/admin/plants' + (plant ? '/' + plant.id : ''), {
      method: plant ? 'PUT' : 'POST', body: data,
    }), { message: plant ? 'Plant updated.' : 'Plant added.', onSuccess: close })}>
      <h2>{plant ? 'Edit ' + plant.code : 'Add a plant'}</h2>
      <div className="form-grid">
        <label>Permanent plant ID<input name="code" defaultValue={plant?.code} placeholder="MB001" maxLength={40} pattern="[A-Za-z0-9_\-]{1,40}" readOnly={!!plant} required /></label>
        <label>Plant name<input name="name" defaultValue={plant?.name} maxLength={255} required /></label>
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
      <div className="admin-actions">
        <button disabled={busy}>{busy ? 'Saving…' : 'Save plant'}</button>
        <button className="outline" type="button" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>
  );
}

function PlantTable({ rows, edit }) {
  const [search, setSearch] = useState('');
  const filter = search.trim().toLowerCase();
  const matches = rows.filter(plant => (plant.code + ' ' + plant.name).toLowerCase().includes(filter));

  return (
    <>
      <label className="search">Search plant records<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
      {matches.length === 0 ? <p>{filter ? 'No matching records.' : 'Add a plant to create its QR label.'}</p> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th scope="col">ID</th><th scope="col">Name</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {matches.map(plant => (
                <tr key={plant.id}>
                  <td>{plant.code}</td><td>{plant.name}</td>
                  <td><span className={'plant-status' + (plant.active ? ' published' : '')}>{plant.active ? 'Published' : 'Archived'}</span></td>
                  <td className="table-actions">
                    <button onClick={() => edit(plant)}>Edit</button>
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
  const [editor, setEditor] = useState(null);
  const [importProgress, setImportProgress] = useState('');
  const [importReview, setImportReview] = useState(null);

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
          <a className="btn outline" href="/api/admin/export">Export QR labels (ZIP)</a>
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
              <PlantTable rows={rows} edit={plant => { if (!busy) openEditor(plant); }} />
            </>
          )}
          {tab === 'import' && (
            <>
              <form onChange={() => setImportReview(null)} onSubmit={submit(async data => {
                setImportProgress('Opening the selected files…');
                try {
                  return await prepareImport(data, (current, total) => setImportProgress('Reading PDF ' + current + ' of ' + total + '…'));
                } finally {
                  setImportProgress('');
                }
              }, { onSuccess: setImportReview, reload: false })}>
                <p>Upload plant PDFs or a ZIP of PDFs. The importer reads the ID and name printed on page two and uses the first gallery photo as the display image.</p>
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
                  <p>Use CSV filenames to override automatic matching. <a href={'data:text/csv;charset=utf-8,' + encodeURIComponent('code,name,image,pdf\r\nMB015,Fiddle-leaf fig,,\r\n')} download="plant-import-template.csv">Download sample CSV</a></p>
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
                <h2>Review plant names</h2>
                <p>Edit any display name below. Existing plant IDs are skipped.</p>
                <div className="tablewrap import-review">
                  <table>
                    <thead><tr><th scope="col">Plant ID</th><th scope="col">Display name</th><th scope="col">Files and preview</th></tr></thead>
                    <tbody>
                      {importReview.entries.map(({ row, status, preview }, index) => (
                        <tr key={index}>
                          <td>{row.code}</td>
                          <td><input aria-label={'Display name for ' + row.code} value={row.name} disabled={busy || Boolean(status)}
                            required maxLength={255} pattern=".*\S.*" onChange={event => {
                              const name = event.target.value;
                              setImportReview(review => ({
                                ...review,
                                entries: review.entries.map((entry, position) => position === index
                                  ? { ...entry, row: { ...entry.row, name } }
                                  : entry),
                              }));
                            }} /></td>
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
            <form onSubmit={submit(data => api('/admin/site', json('PUT', Object.fromEntries(data))), { message: 'Website content saved.' })}>
              <label>Site title<input name="title" maxLength={255} defaultValue={site.settings.title === 'Herbal Garden' ? 'Mahashakti Ayurved Botanical Garden' : site.settings.title} required /></label>
              <label>Homepage introduction<textarea name="intro" defaultValue={site.settings.intro} /></label>
              <label>About the garden<textarea name="about" rows="8" defaultValue={site.settings.about === 'Our company information will be updated soon.' ? '' : site.settings.about} /></label>
              <button disabled={busy}>Save website content</button>
            </form>
          ) : <button disabled={busy} onClick={() => run(() => refresh(), { reload: false })}>Retry loading site settings</button>)}
          {tab === 'gallery' && (
            <>
              <form onSubmit={event => {
                const form = event.currentTarget;
                submit(data => api('/admin/gallery', { method: 'POST', body: data }), { message: 'Gallery item uploaded.', onSuccess: () => form.reset() })(event);
              }}>
                <label>Media type<select name="kind"><option value="image">Image</option><option value="video">Video (MP4)</option></select></label>
                <label>Media file<input name="file" type="file" accept="image/jpeg,image/png,image/webp,video/mp4" required /></label>
                <label>Caption<input name="caption" maxLength={255} /></label>
                <button disabled={busy}>{busy ? 'Uploading…' : 'Upload media'}</button>
              </form>
              {site?.gallery.map(item => (
                <div className="mediaitem" key={item.id}>
                  {item.kind === 'image' ? <img src={media(item.file_key)} alt="" /> : <video src={media(item.file_key)} controls preload="metadata" />}
                  <span>{item.caption || (item.kind === 'image' ? 'Image' : 'Video')}</span>
                  <button className="outline" disabled={busy} onClick={() => run(() => api('/admin/gallery/' + item.id, { method: 'DELETE' }), { message: 'Gallery item removed.' })}>Remove</button>
                </div>
              ))}
            </>
          )}
        </section>
      </main>
    </>
  );
}
