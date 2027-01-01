<script lang="ts">
  import { EMAIL_FONT_STACK } from "../styles";

  let {
    href,
    label,
  }: {
    href: string;
    label: string;
  } = $props();
</script>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="lt-btn-wrap" style="margin:22px 0 0 0;">
  <tbody>
  <tr>
    <td
      align="center"
      bgcolor="#163A70"
      class="lt-cta-td"
      style="background-color:#163A70;border-radius:4px;"
    >
      <a
        href={href}
        target="_blank"
        class="lt-cta-btn"
        style="display:inline-block;padding:11px 22px;background-color:#163A70;color:#FFFFFF;font-family:{EMAIL_FONT_STACK};font-size:14px;font-weight:600;line-height:18px;text-decoration:none;border-radius:4px;"
      >
        {label}
      </a>
    </td>
  </tr>
  </tbody>
</table>
