<script lang="ts">
  import { EMAIL_FONT_STACK, EMAIL_MONO_STACK, isRtlEmailLocale } from "../styles";
  import type { EmailLocale, LedgerSlipRow } from "../types";

  let {
    locale,
    rows,
  }: {
    locale: EmailLocale;
    rows: LedgerSlipRow[];
  } = $props();

  const rtl = $derived(isRtlEmailLocale(locale));
  const align = $derived(rtl ? "right" : "left");
  const valueAlign = $derived(rtl ? "left" : "right");

  const valueColor = (tone: LedgerSlipRow["tone"]) => {
    if (tone === "approved") return "#0F6B5C";
    if (tone === "warning") return "#9A5510";
    return "#12171D";
  };

  const valueClass = (tone: LedgerSlipRow["tone"]) => {
    if (tone === "approved") return "lt-kv-cell lt-kv-v lt-kv-ok";
    if (tone === "warning") return "lt-kv-cell lt-kv-v lt-kv-warn";
    return "lt-kv-cell lt-kv-v";
  };
</script>

<table
  role="presentation"
  width="100%"
  cellpadding="0"
  cellspacing="0"
  border="0"
  class="lt-slip"
  bgcolor="#FAFBFA"
  style="width:100%;margin:18px 0 22px 0;background-color:#FAFBFA;border:1px solid #D7DDD9;border-radius:6px;border-collapse:separate;overflow:hidden;"
>
  <tbody>
  {#each rows as row, index}
    <tr>
      <td
        class="lt-kv-cell lt-kv-k"
        valign="top"
        align={align}
        style="padding:{index === 0 ? '12px' : '10px'} 14px {index === rows.length - 1 ? '12px' : '10px'} 14px;{index === 0 ? '' : 'border-top:1px solid #D7DDD9;'}font-family:{EMAIL_FONT_STACK};font-size:12.5px;line-height:18px;color:#4E5968;text-align:{align};white-space:nowrap;width:36%;"
      >
        {row.label}
      </td>
      <td
        class={valueClass(row.tone)}
        valign="top"
        align={valueAlign}
        dir={row.mono ? "ltr" : rtl ? "rtl" : "ltr"}
        style="padding:{index === 0 ? '12px' : '10px'} 14px {index === rows.length - 1 ? '12px' : '10px'} 14px;{index === 0 ? '' : 'border-top:1px solid #D7DDD9;'}font-family:{row.mono ? EMAIL_MONO_STACK : EMAIL_FONT_STACK};font-size:12.5px;line-height:18px;font-weight:600;color:{valueColor(row.tone)};text-align:{row.mono && rtl ? 'left' : valueAlign};word-break:break-word;"
      >
        {row.value}
      </td>
    </tr>
  {/each}
  </tbody>
</table>
