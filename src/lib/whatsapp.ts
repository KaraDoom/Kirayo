/** Opens WhatsApp with a message to this number, ready to send. */
export const whatsAppLink = (phone: string, message: string) =>
  `https://wa.me/${phone.replace("+", "")}?text=${encodeURIComponent(message)}`;
