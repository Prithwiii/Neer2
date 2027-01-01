import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
  deleteContact,
  getContacts,
  saveContact,
} from "../services/contactService";

const categories = {
  emergency: { label: "Emergency Contacts", kicker: "Urgent support", icon: "!" },
  staff: { label: "Staff Contacts", kicker: "Building team", icon: "S" },
  committee: { label: "Committee Members", kicker: "Leadership", icon: "C" },
  other: { label: "Other Contacts", kicker: "Useful numbers", icon: "O" },
};

// Same rules as the server, which is what actually enforces them.
const managedCategories = {
  admin: ["emergency", "committee", "other"],
  committee: ["committee", "other"],
  staff: ["staff", "other"],
  resident: ["other"],
};

function ContactForm({ contact, allowed, defaultCategory, onSave, onCancel }) {
  const [form, setForm] = useState({
    name: contact?.name || "",
    phone: contact?.phone || "",
    designation: contact?.designation || "",
    category: contact?.category || defaultCategory,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleChange = ({ target }) =>
    setForm((previous) => ({ ...previous, [target.name]: target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(form, contact?._id);
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  };

  return (
    <form className="contact-card contact-form" onSubmit={handleSubmit}>
      <h3>{contact ? "Edit contact" : "Add a contact"}</h3>
      <label>
        Name
        <input name="name" value={form.name} onChange={handleChange} maxLength={100} required />
      </label>
      <label>
        Phone
        <input name="phone" type="tel" value={form.phone} onChange={handleChange} maxLength={21} required />
      </label>
      <label>
        Designation
        <input name="designation" value={form.designation} onChange={handleChange} maxLength={100} required />
      </label>
      <label>
        Category
        <select name="category" value={form.category} onChange={handleChange}>
          {allowed.map((key) => (
            <option key={key} value={key}>{categories[key].label}</option>
          ))}
        </select>
      </label>
      {error && <p className="form-message error-message" role="alert">{error}</p>}
      <div className="contact-actions">
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="primary" disabled={saving}>
          {saving ? "Saving..." : "Save contact"}
        </button>
      </div>
    </form>
  );
}

function ContactDirectory({ role }) {
  const { type } = useParams();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // null: closed, "new": adding, otherwise the ID of the contact being edited
  const [editing, setEditing] = useState(null);
  const allowed = managedCategories[role] || [];
  // the category the create form starts on, if this user can add on this page
  const createCategory = !type ? allowed[0] : allowed.includes(type) ? type : undefined;

  const refresh = useCallback(async () => {
    setContacts(await getContacts(type));
  }, [type]);

  useEffect(() => {
    let isCurrent = true;

    const load = async () => {
      setLoading(true);
      setError("");
      setEditing(null);
      setContacts([]);
      try {
        const data = await getContacts(type);
        if (isCurrent) setContacts(data);
      } catch (loadError) {
        if (isCurrent) setError(loadError.message);
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    load();
    return () => {
      isCurrent = false;
    };
  }, [type]);

  const handleSave = async (form, id) => {
    await saveContact(form, id);
    setEditing(null);
    try {
      await refresh();
      setError("");
    } catch {
      setError("The contact was saved, but the list could not be refreshed.");
    }
  };

  const handleDelete = async (contact) => {
    const label = contact.name || "this unreadable contact";
    if (!window.confirm(`Delete ${label}?`)) return;
    try {
      await deleteContact(contact._id);
      setContacts((previous) => previous.filter(({ _id }) => _id !== contact._id));
      setError("");
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const countOf = (...keys) =>
    contacts.filter(({ category }) => keys.includes(category)).length;

  if (!type) {
    return (
      <div className="dashboard-page nx"><div className="contacts-page">
        <div className="page-header-row">
          <div>
            <p className="eyebrow">Directory</p>
            <h1>Contact Directory</h1>
            <p className="contacts-intro">Trusted building contacts, organised for quick access when you need them.</p>
          </div>
          {createCategory && editing !== "new" && (
            <button type="button" className="primary" onClick={() => setEditing("new")}>Create contact</button>
          )}
        </div>

        {editing === "new" && (
          <div className="contact-create-panel">
            <ContactForm allowed={allowed} defaultCategory={createCategory} onSave={handleSave} onCancel={() => setEditing(null)} />
          </div>
        )}

        {error && <p className="form-message error-message" role="alert">{error}</p>}

        <div className="feature-stat-grid" aria-label="Directory summary">
          <div className="feature-stat-card"><span>Total contacts</span><strong>{loading ? "…" : contacts.length}</strong></div>
          <div className="feature-stat-card"><span>Emergency</span><strong>{loading ? "…" : countOf("emergency")}</strong></div>
          <div className="feature-stat-card"><span>Building team</span><strong>{loading ? "…" : countOf("staff", "committee")}</strong></div>
        </div>

        <div className="contact-directory-grid">
          {Object.entries(categories).map(([key, { label, kicker, icon }]) => (
            <Link key={key} to={`/contacts/${key}`} className="contact-option-card">
              <div className={`contact-option-icon contact-option-icon-${key}`} aria-hidden="true">{icon}</div>
              <div className="contact-option-content">
                <p className="contact-option-kicker">{kicker}</p>
                <h2>{label}</h2>
                <p>View the available contacts for {label.toLowerCase()}.</p>
              </div>
              <span className="contact-option-arrow" aria-hidden="true">-&gt;</span>
            </Link>
          ))}
        </div>
      </div></div>
    );
  }

  return (
    <div className="dashboard-page nx"><div className="contacts-page">
      <div className="page-header-row contact-header-row">
        <div>
          <p className="eyebrow">Directory</p>
          <h1>{categories[type]?.label || "Contact List"}</h1>
        </div>
        <div className="header-actions contact-actions">
          {createCategory && editing !== "new" && (
            <button type="button" className="primary" onClick={() => setEditing("new")}>Create contact</button>
          )}
          <Link to="/contacts" className="secondary-link">Back to directory</Link>
        </div>
      </div>

      {error && <p className="form-message error-message" role="alert">{error}</p>}
      {loading && <p>Loading contacts...</p>}

      {!loading && !error && contacts.length === 0 && editing !== "new" && (
        <div className="feature-empty-state"><span className="feature-empty-icon">◎</span><strong>No contacts available yet</strong><span>There are no contacts listed for this category.</span></div>
      )}

      <div className="contact-list">
        {editing === "new" && (
          <ContactForm allowed={allowed} defaultCategory={createCategory} onSave={handleSave} onCancel={() => setEditing(null)} />
        )}
        {contacts.map((contact) =>
          editing === contact._id ? (
            <ContactForm key={contact._id} allowed={allowed} contact={contact} onSave={handleSave} onCancel={() => setEditing(null)} />
          ) : (
            <div key={contact._id} className="contact-card">
              <div className="contact-card-top">
                <div className="contact-avatar" aria-hidden="true">
                  {contact.name?.charAt(0)?.toUpperCase() || "?"}
                </div>
                <span className="contact-badge">{categories[contact.category]?.label || "Contact"}</span>
              </div>
              {contact.unreadable ? (
                <div className="contact-card-heading">
                  <h3>Contact unavailable</h3>
                  <p>This record could not be verified, so its details are hidden.</p>
                </div>
              ) : (
                <>
                  <div className="contact-card-heading">
                    <h3>{contact.name}</h3>
                    <p>{contact.designation}</p>
                  </div>
                  <div className="contact-phone-row">
                    <span className="contact-detail-label">Phone</span>
                    <strong>{contact.phone}</strong>
                  </div>
                </>
              )}
              {contact.canEdit && (
                <div className="contact-actions contact-card-actions">
                  <button type="button" className="secondary" onClick={() => setEditing(contact._id)}>Edit</button>
                  <button type="button" className="secondary" onClick={() => handleDelete(contact)}>Delete</button>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div></div>
  );
}

export default ContactDirectory;
