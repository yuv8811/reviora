const ratingNumbers = [1, 2, 3, 4, 5];
export const starterLayout = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Share Your Experience</title>
</head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#222;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f5f7">
<tr><td align="center" style="padding:35px 12px;">
  <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">
    <tr><td align="center" style="padding:30px 20px;border-bottom:1px solid #eeeeee;">
      <h2 style="margin:0;font-size:24px;letter-spacing:1px;color:#171717;">{{store}}</h2>
    </td></tr>
    <tr><td align="center" style="padding:40px 30px 20px;">
      <p style="font-size:12px;letter-spacing:2px;color:#888;margin:0 0 15px;">WE'D LOVE YOUR FEEDBACK</p>
      <h1 style="font-size:30px;line-height:1.3;margin:0 0 18px;color:#171717;">How did we do?</h1>
      <p style="font-size:15px;line-height:1.8;color:#666;margin:0;">{{message}}</p>
    </td></tr>
    <tr><td style="padding:20px 30px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8f8f8;border:1px solid #eeeeee;border-radius:10px;">
        <tr><td align="center" style="padding:25px 15px;">
          <p style="font-size:11px;letter-spacing:1.5px;color:#999;margin:0 0 12px;">YOUR RECENT PURCHASE</p>
          <h2 style="font-size:19px;color:#222;margin:0;">{{product}}</h2>
        </td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:25px 20px 35px;">
      <h2 style="font-size:21px;color:#222;margin:0 0 10px;">Rate your experience</h2>
      <p style="font-size:14px;color:#888;margin:0 0 22px;">Choose a star rating below to get started.</p>
      <table cellpadding="0" cellspacing="0" border="0"><tr>
${ratingNumbers.map((n) => `        <td style="padding:0 4px;"><a href="{{rating_${n}_url}}" style="font-size:30px;color:#f5ad35;text-decoration:none;">★</a></td>`).join("\n")}
      </tr></table>
      <p style="font-size:12px;color:#999;margin:12px 0 22px;">Your feedback takes just a minute.</p>
      <a href="{{review_link}}" style="display:inline-block;padding:16px 38px;background:#171717;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:bold;letter-spacing:0.5px;text-transform:uppercase;">{{button}}</a>
    </td></tr>
    <tr><td align="center" bgcolor="#fafafa" style="padding:28px 25px;border-top:1px solid #eeeeee;">
      <h3 style="font-size:18px;color:#222;margin:0 0 10px;">Thank you for your support!</h3>
      <p style="font-size:13px;line-height:1.7;color:#888;margin:0;">Every review makes a difference. We appreciate you being our customer.</p>
    </td></tr>
    <tr><td align="center" style="padding:25px 20px;">
      <p style="font-size:12px;line-height:1.8;color:#aaa;margin:0;">You're receiving this email because you recently purchased from {{store}}.<br><br>
        © {{current_year}} {{store}}. All rights reserved.<br>
        {{unsubscribe_link}}
      </p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

export const defaultTemplate = {
  subject: "How was your {{product}}?",
  body: "Thanks for shopping with {{store}}!\n\nWe hope you're enjoying your purchase. Your opinion matters to us. Take a moment to share your experience and help other customers shop with confidence.",
  button: "Write a review",
  layout: starterLayout,
};

export const layoutLimit = 20000;
