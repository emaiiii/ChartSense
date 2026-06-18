// ReasoningBox — labeled textarea for the user's pre-answer reasoning + a save
// button. Fully controlled (the page owns the value so it can persist/restore
// per challenge). `saved` drives transient "Saved ✓" feedback. Input styling
// reuses the .login-input look via .reasoning-input. Accessible: explicit label
// tied to the textarea, status region for the save confirmation.

interface ReasoningBoxProps {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  saved: boolean;
}

export default function ReasoningBox({ value, onChange, onSave, saved }: ReasoningBoxProps) {
  return (
    <div className="reasoning-box">
      <label className="reasoning-label" htmlFor="reasoning-input">
        Explain your reasoning
      </label>
      <textarea
        id="reasoning-input"
        className="reasoning-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={5}
        placeholder="What in the chart drives your call? (saved locally)"
      />
      <div className="reasoning-actions">
        <button type="button" className="share-btn" onClick={onSave}>
          Save note
        </button>
        <span className="reasoning-saved" role="status" aria-live="polite">
          {saved ? 'Saved ✓' : ''}
        </span>
      </div>
    </div>
  );
}
