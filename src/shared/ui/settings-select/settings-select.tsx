import type React from "react";
import type { SettingsSelectTypes } from "./settings-select.types";
import styles from "./settings-select.module.css";

export const SettingsSelect: React.FC<SettingsSelectTypes.Props> = (props) => (
  <div className={styles.root}>
    <label htmlFor={props.id}>{props.label}</label>
    <select
      id={props.id}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
      aria-describedby={props.hintId}
    >
      {props.options.map((option) => (
        <option key={option.value} value={option.value} lang={option.lang}>
          {option.label}
        </option>
      ))}
    </select>
    <p id={props.hintId}>{props.hint}</p>
    {props.status && <p role="status">{props.status}</p>}
  </div>
);
