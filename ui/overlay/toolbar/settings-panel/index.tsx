import { memo } from "react";
import {
  HelpTooltip,
  IconButton,
  IconMoon,
  IconSun,
  Switch,
  usePanelPresence,
} from "../../../design-system";
import { COLOR_OPTIONS, type ToolbarViewModel, type ToolbarActions } from "../types";
import { CheckboxField } from "./checkbox-field";
import styles from "./styles.module.scss";

/** Document-local settings panel consuming unified --ba-* semantic tokens. */
export const SettingsPanel = memo(function SettingsPanel({ model, actions }: {
  model: ToolbarViewModel;
  actions: ToolbarActions;
}) {
  const { ref } = usePanelPresence(model.settingsOpen, { keepMounted: true });
  const theme = model.darkMode ? "dark" : "light";

  return (
    <div
      className={styles.settingsPanel}
      ref={ref}
      role="group"
      aria-label="批注设置"
      data-ba-settings-panel=""
      hidden={!model.settingsOpen}
      data-theme={theme}
    >
      <div className={styles.settingsHeader}>
        <span className={styles.settingsBrand}>批注设置</span>
        <IconButton
          label={model.darkMode ? "切换浅色模式" : "切换深色模式"}
          icon={model.darkMode ? <IconSun size={16} /> : <IconMoon size={16} />}
          tone="secondary"
          size="sm"
          shape="circle"
          onClick={actions.onToggleTheme}
        />
      </div>

      <div className={styles.divider} role="separator" />

      <div className={styles.settingsSection}>
        <div className={styles.settingsRow}>
          <span className={styles.settingsLabel}>
            包含图片和文件
            <HelpTooltip content="发送反馈时附带截图、图片和文件" />
          </span>
          <Switch
            aria-label="包含图片和文件"
            checked={model.settings.includeImages}
            onChange={(event) => actions.onSettingsChange({ includeImages: event.target.checked })}
          />
        </div>
        <div className={styles.settingsRow}>
          <span className={styles.settingsLabel}>
            包含 React 诊断
            <HelpTooltip content="发送反馈时附带组件 props、state 和 hooks 诊断" />
          </span>
          <Switch
            aria-label="包含 React 诊断"
            checked={model.settings.includeReact}
            onChange={(event) => actions.onSettingsChange({ includeReact: event.target.checked })}
          />
        </div>
        <div className={styles.settingsRow}>
          <span className={styles.settingsLabel}>
            自动发送
            <HelpTooltip content="保存反馈时按上述策略自动加入发送队列" />
          </span>
          <Switch
            aria-label="自动发送"
            checked={model.settings.autoSubmit}
            onChange={(event) => actions.onSettingsChange({ autoSubmit: event.target.checked })}
          />
        </div>
        <div className={styles.settingsRow}>
          <span className={styles.settingsLabel}>
            发送前确认范围
            <HelpTooltip content="关闭时点击发送直接提交；开启时先核对跨页范围" />
          </span>
          <Switch
            aria-label="发送前确认范围"
            checked={model.settings.confirmBeforeSend}
            onChange={(event) => actions.onSettingsChange({ confirmBeforeSend: event.target.checked })}
          />
        </div>
      </div>

      <div className={styles.divider} role="separator" />

      <div className={styles.settingsSection}>
        <div className={`${styles.settingsLabel} ${styles.settingsLabelMarker}`}>标记颜色</div>
        <div className={styles.colorOptions} role="group" aria-label="标记颜色">
          {COLOR_OPTIONS.map(({ value, label }) => {
            const selected = model.settings.markerColor === value;
            return (
              <button
                key={value}
                type="button"
                className={`${styles.colorOption} ${selected ? styles.selected : ""}`}
                style={{ "--swatch": value } as React.CSSProperties}
                aria-label={label}
                aria-pressed={selected}
                onClick={() => actions.onSettingsChange({ markerColor: value })}
              />
            );
          })}
        </div>
      </div>

      <div className={styles.divider} role="separator" />

      <div className={styles.settingsSection}>
        <CheckboxField
          label="阻止页面交互"
          checked={model.settings.blockInteractions}
          onChange={(event) => actions.onSettingsChange({ blockInteractions: event.target.checked })}
        />
      </div>
    </div>
  );
});
