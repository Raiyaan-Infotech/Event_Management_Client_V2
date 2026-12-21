import { GroupForm } from "../_components/group-form";

export const metadata = { title: "Add New Group" };

/** Add New Group. Shares its form with the edit route. */
export default function AddGroupPage() {
    return <GroupForm />;
}
