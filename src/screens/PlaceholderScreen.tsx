import { Center, Stack, Text, Title } from "@mantine/core";

type PlaceholderScreenProps = {
  title: string;
  description: string;
};

export const PlaceholderScreen = ({ title, description }: PlaceholderScreenProps) => {
  return (
    <Center className="screen">
      <Stack align="center" gap="xs">
        <Title order={2}>{title}</Title>
        <Text c="dimmed" ta="center">
          {description}
        </Text>
      </Stack>
    </Center>
  );
};
