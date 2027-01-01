import { useState } from "react";

const HousehelpCard = ({
    posting,
    isAuthenticated,
    onClose,
    onEdit,
    onDelete,
}) => {

    const userId = localStorage.getItem("userId");
    const role = localStorage.getItem("role");
    const [editing, setEditing] = useState(false);
    const [formData, setFormData] = useState(null);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    const isOwner =
        userId &&
        posting.postedBy?._id?.toString() === userId;

    const isStaff =
        role === "staff";
    const isPrivileged = role === "committee" || role === "admin";

    const canClose =
        isAuthenticated &&
        posting.status === "open" &&
        (isOwner || isStaff || isPrivileged);

    const openEdit = () => {
        setFormData({
            residentName: posting.residentName,
            flatNumber: posting.flatNumber,
            hours: posting.hours,
            mobileNumber: posting.mobileNumber,
        });
        setError("");
        setEditing(true);
    };

    const saveEdit = async (event) => {
        event.preventDefault();
        try {
            setSaving(true);
            setError("");
            await onEdit(posting._id, formData);
            setEditing(false);
        } catch (editError) {
            setError(editError.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <article className="househelp-card">

            <div className="househelp-card-heading">
                <div>
                    <p className="househelp-card-kicker">Househelp request</p>
                    <h3>Flat {posting.flatNumber}</h3>
                </div>
                <span className={`status-badge ${posting.status === "open" ? "househelp-open" : "completed"}`}>
                    {posting.status === "open" ? "Open" : "Closed"}
                </span>
            </div>

            {editing ? (
                <form onSubmit={saveEdit} className="househelp-form">
                    {[
                        ["residentName", "Resident name"],
                        ["flatNumber", "Flat number"],
                        ["hours", "Preferred hours"],
                        ["mobileNumber", "Mobile number"],
                    ].map(([field, label]) => (
                        <label className="househelp-form-field" key={field}>
                            {label}
                            <input
                                type={field === "mobileNumber" ? "tel" : "text"}
                                value={formData[field]}
                                onChange={(event) =>
                                    setFormData((current) => ({
                                        ...current,
                                        [field]: event.target.value,
                                    }))
                                }
                                required
                            />
                        </label>
                    ))}
                    {error && <p className="form-message error-message">{error}</p>}
                    <div className="househelp-card-actions">
                        <button type="submit" disabled={saving}>
                            {saving ? "Saving..." : "Save changes"}
                        </button>
                        <button
                            type="button"
                            className="secondary"
                            onClick={() => setEditing(false)}
                            disabled={saving}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            ) : (
                <>
                    <p>
                        <span className="househelp-detail-label">Resident</span>
                        {posting.residentName}
                    </p>

                    <p>
                        <span className="househelp-detail-label">Preferred hours</span>
                        {posting.hours}
                    </p>

                    <p>
                        <span className="househelp-detail-label">Mobile</span>
                        {posting.mobileNumber}
                    </p>
                </>
            )}

            <div className="househelp-card-actions">

                {!editing && isAuthenticated && isOwner && (
                    <button
                        className="secondary"
                        onClick={openEdit}
                    >
                        Edit
                    </button>
                )}

                {canClose && (
                    <button
                        className="secondary"
                        onClick={() => onClose(posting._id)}
                    >
                        Mark as closed
                    </button>
                )}

                {!editing && isAuthenticated && (isOwner || isPrivileged) && (
                    <button
                        className="secondary"
                        onClick={() => onDelete(posting._id)}
                    >
                        Delete
                    </button>
                )}

            </div>

        </article>
    );
};

export default HousehelpCard;