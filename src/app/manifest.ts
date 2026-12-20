export default function manifest() {
  return {
    name: "PathMapper",
    short_name: "PathMapper",
    start_url: "/plan",
    display: "standalone",
    background_color: "#faf9f5",
    theme_color: "#102f29",
    icons: [192, 512].map((n) => ({
      src: "/icon-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
