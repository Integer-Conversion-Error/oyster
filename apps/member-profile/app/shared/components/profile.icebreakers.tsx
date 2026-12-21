import React, { type PropsWithChildren, useContext, useState } from 'react';

import { type IcebreakerResponse } from '@oyster/core/member-profile/ui';

import { Select, SelectItem } from '@oyster/ui/select';

// Types

export type PromptNumber = '1' | '2' | '3';

// Context

type PromptIds = Record<PromptNumber, string | null>;

const initialPromptIds: PromptIds = {
  '1': null,
  '2': null,
  '3': null,
};

const IcebreakerContext = React.createContext({
  promptIds: initialPromptIds,
  setPromptId(_number: PromptNumber, _promptId: string) {},
});

// Hook

export function useIcebreakerContext() {
  return useContext(IcebreakerContext);
}

// Provider

type IcebreakersProviderProps = PropsWithChildren<{
  icebreakerResponses: readonly Pick<IcebreakerResponse, 'promptId' | 'text'>[];
}>;

export function IcebreakersProvider({
  children,
  icebreakerResponses,
}: IcebreakersProviderProps) {
  const [promptIds, setPromptIds] = useState<PromptIds>(() => ({
    '1': icebreakerResponses[0]?.promptId ?? null,
    '2': icebreakerResponses[1]?.promptId ?? null,
    '3': icebreakerResponses[2]?.promptId ?? null,
  }));

  function setPromptId(number: PromptNumber, promptId: string) {
    setPromptIds((promptIds) => {
      return {
        ...promptIds,
        [number]: promptId,
      };
    });
  }

  return (
    <IcebreakerContext.Provider
      value={{
        promptIds,
        setPromptId,
      }}
    >
      {children}
    </IcebreakerContext.Provider>
  );
}

export function IcebreakerSelect({
  name,
  number,
  prompts,
}: {
  name: string;
  number: PromptNumber;
  prompts: readonly { id: string; text: string }[];
}) {
  const { promptIds, setPromptId } = useIcebreakerContext();
  const current = promptIds[number];
  const used = Object.values(promptIds);
  return (
    <Select
      id={name}
      name={name}
      value={current ?? ''}
      onValueChange={(value) => setPromptId(number, value)}
      required
      viewportClassName="max-h-[21rem] snap-y snap-mandatory overscroll-contain"
    >
      {prompts
        .filter(({ id }) => id === current || !used.includes(id))
        .map(({ id, text }) => (
          <SelectItem key={id} value={id} className="h-14 snap-start">
            {text}
          </SelectItem>
        ))}
    </Select>
  );
}
