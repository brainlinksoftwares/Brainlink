/**
 * Single source of truth for verified contact details, business info and
 * social links. Every page pulls from here instead of hardcoding values,
 * so a change only needs to happen once.
 */
export const siteConfig = {
  name: "Brainlink Softwares",
  domain: "brainlink.in",
  email: "team.brainlink@gmail.com",
  phone: "+91 81262 80200",
  phoneHref: "tel:+918126280200",
  whatsappNumber: "918126280200",
  whatsappHref: (text = "Hi, Brainlink Softwares") =>
    `https://wa.me/918126280200?text=${encodeURIComponent(text)}`,
  // Registered / head office. Kept as a single string for short mentions.
  address: "Ward 10, Prithviganj, Meena Market Road, Kanth, Distt. Moradabad, Uttar Pradesh 244501",
  offices: [
    {
      label: "Head Office",
      address: "Ward 10, Prithviganj, Meena Market Road, Kanth, Distt. Moradabad, Uttar Pradesh 244501",
    },
    {
      label: "Remote Office",
      address: "Knowledge Park 2, Greater Noida, Uttar Pradesh",
    },
  ],
  msmeUdyam: "UDYAM-UP-59-0113622",
  hours: {
    weekdays: "Mon – Sat: 10:00 AM – 7:00 PM IST",
    weekend: "Sunday: WhatsApp only",
  },
  social: {
    linkedin: "https://www.linkedin.com/company/brainlinksoftwares/",
    instagram: "https://www.instagram.com/brainlinksoftwares/",
    x: "https://x.com/BrainlinkIndia",
  },
};
