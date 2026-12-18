import { Card, CardContent, Box, Typography } from "@mui/material";

// Helper function to check if color is a hex code
const isHexColor = (color) => {
  return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color);
};

// Helper function to convert hex to rgba with opacity
const hexToRgba = (hex, opacity) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (result) {
    const r = parseInt(result[1], 16);
    const g = parseInt(result[2], 16);
    const b = parseInt(result[3], 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  // Handle 3-digit hex codes
  const shortHex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(hex);
  if (shortHex) {
    const r = parseInt(shortHex[1] + shortHex[1], 16);
    const g = parseInt(shortHex[2] + shortHex[2], 16);
    const b = parseInt(shortHex[3] + shortHex[3], 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  return hex;
};

export const StatCard = ({
  title,
  value,
  icon,
  color = "primary",
  size = "medium",
}) => {
  const isHex = isHexColor(color);
  const colorValue = isHex
    ? color
    : (theme) => theme.palette[color]?.main || theme.palette.primary.main;
  const bgColor = isHex
    ? hexToRgba(color, 0.08) // ~14 in hex is approximately 0.08 opacity
    : (theme) =>
        `${theme.palette[color]?.main || theme.palette.primary.main}14`;
  const borderColor = isHex
    ? hexToRgba(color, 0.2) // ~33 in hex is approximately 0.2 opacity
    : (theme) =>
        `${theme.palette[color]?.main || theme.palette.primary.main}33`;

  // Size configurations
  const sizeConfig = {
    small: {
      padding: 1.5,
      iconSize: 40,
      iconFontSize: 20,
      borderRadius: 2,
      titleVariant: "body2",
      valueVariant: "h5",
      titleFontSize: "0.875rem",
      valueFontWeight: 700,
      gap: 1.5,
    },
    medium: {
      padding: 2.5,
      iconSize: 52,
      iconFontSize: 26,
      borderRadius: 2.5,
      titleVariant: "body1",
      valueVariant: "h4",
      titleFontSize: "1rem",
      valueFontWeight: 700,
      gap: 2,
    },
    big: {
      padding: 3,
      iconSize: 64,
      iconFontSize: 32,
      borderRadius: 3,
      titleVariant: "body1",
      valueVariant: "h3",
      titleFontSize: "1rem",
      valueFontWeight: 800,
      gap: 2.5,
    },
  };

  const config = sizeConfig[size] || sizeConfig.small;

  return (
    <Card
      sx={{
        height: "100%",
        borderRadius: config.borderRadius,
        border: "1px solid",
        borderColor: "divider",
        boxShadow: "none",
        bgcolor: bgColor,
      }}
    >
      <CardContent sx={{ p: config.padding }}>
        <Box
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          gap={config.gap}
        >
          <Box>
            <Typography
              variant={config.titleVariant}
              sx={{
                color: "text.secondary",
                fontWeight: 600,
                letterSpacing: 0.2,
                fontSize: config.titleFontSize,
              }}
              gutterBottom
            >
              {title}
            </Typography>
            <Typography
              variant={config.valueVariant}
              sx={{
                fontWeight: config.valueFontWeight,
                lineHeight: 1.1,
                color: colorValue,
              }}
            >
              {value}
            </Typography>
          </Box>

          {/* icon pill */}
          <Box
            sx={{
              width: config.iconSize,
              height: config.iconSize,
              borderRadius: config.borderRadius,
              display: "grid",
              placeItems: "center",
              bgcolor: bgColor,
              border: "1px solid",
              borderColor: borderColor,
              color: colorValue,
              "& svg": { fontSize: config.iconFontSize },
            }}
          >
            {icon}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};
