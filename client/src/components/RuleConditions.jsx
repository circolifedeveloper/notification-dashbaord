import { CONDITION_OP_LABELS } from "../utils/format.js";

const EMPTY = { field: "user.role", op: "eq", value: "", customField: "" };

export default function RuleConditions({ value = [], onChange, fields = [], ops = [] }) {
    const add = () => onChange([...value, { ...EMPTY }]);

    const update = (index, patch) => {
        onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    };

    const remove = (index) => onChange(value.filter((_, i) => i !== index));

    return (
        <div className="space-y-3">
            {value.map((row, index) => {
                const known = fields.includes(row.field);
                const fieldSelect = known ? row.field : "__custom";
                return (
                    <div key={index} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-12">
                        <select
                            className="input sm:col-span-4"
                            value={fieldSelect}
                            onChange={(event) => {
                                const next = event.target.value;
                                if (next === "__custom") update(index, { field: row.customField || "", customField: row.customField || "" });
                                else update(index, { field: next, customField: "" });
                            }}
                        >
                            {fields.map((field) => (
                                <option key={field} value={field}>
                                    {field}
                                </option>
                            ))}
                            <option value="__custom">Custom field</option>
                        </select>
                        {fieldSelect === "__custom" && (
                            <input
                                className="input sm:col-span-4"
                                placeholder="e.g. subscription.endsAt"
                                value={row.customField || row.field}
                                onChange={(event) => update(index, { customField: event.target.value, field: event.target.value })}
                            />
                        )}
                        <select className="input sm:col-span-3" value={row.op} onChange={(event) => update(index, { op: event.target.value })}>
                            {ops.map((op) => (
                                <option key={op} value={op}>
                                    {CONDITION_OP_LABELS[op] || op}
                                </option>
                            ))}
                        </select>
                        {row.op !== "exists" && (
                            <input
                                className="input sm:col-span-4"
                                placeholder={row.op === "in" ? "Comma-separated values" : "Value"}
                                value={row.value}
                                onChange={(event) => update(index, { value: event.target.value })}
                            />
                        )}
                        <button type="button" className="btn-secondary sm:col-span-1" onClick={() => remove(index)}>
                            Remove
                        </button>
                    </div>
                );
            })}
            <button type="button" className="btn-secondary" onClick={add}>
                Add condition
            </button>
            <p className="text-xs text-slate-500">
                All conditions must match. Custom fields are stored for the other repo to evaluate against Circolife data.
            </p>
        </div>
    );
}
