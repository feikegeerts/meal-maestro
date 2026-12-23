import { ChatBodySchema, RecipePutBodySchema } from "../request-schemas";

describe("ChatBodySchema", () => {
  it("keeps sections and times from the form state", () => {
    const current_form_state = {
      title: "Lasagne",
      prep_time: 20,
      total_time: null,
      sections: [
        {
          id: "s1",
          title: "Sauce",
          ingredients: [{ id: "i1", name: "Tomato", amount: 400, unit: "g" }],
          instructions: "Simmer.",
        },
      ],
    };

    const parsed = ChatBodySchema.parse({ message: "Hi", context: { current_form_state } });

    expect(parsed.context?.current_form_state).toEqual(current_form_state);
  });
});

describe("RecipePutBodySchema", () => {
  it("accepts null to clear the cuisine and still rejects unknown values", () => {
    expect(RecipePutBodySchema.parse({ cuisine: null })).toEqual({ cuisine: null });
    expect(RecipePutBodySchema.safeParse({ cuisine: "martian" }).success).toBe(false);
  });
});
