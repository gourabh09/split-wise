import { Models } from "appwrite";
import { useGetCurrentUser } from "@/lib/react-query/queries";
import ActivityImage from "./ActivityImage";
import DateDisplay from "./DateDisplay";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/shared";
import { useState } from "react";
import { toast } from "@/components/ui/use-toast";
import { useDeleteActivity } from "@/lib/react-query/queries";

type UserCardProps = {
  activity: Models.Document;
};

const ActivityCard = ({ activity }: UserCardProps) => {
  const { data: currentUser } = useGetCurrentUser();
  const [modal, setModal] = useState(false);

  const toggleModal = () => {
    setModal(!modal);
  };

  const { mutateAsync: deleteActivityMutation, isLoading: isLoadingExpense } =
    useDeleteActivity();

  const handleDelete = async () => {
    try {
      setModal(false);
      await deleteActivityMutation({ activityId: activity.$id });
      toast({
        title: `Expense Deleted Successfully.`,
      });
    } catch (error) {
      toast({
        title: `Failed to delete activity. Please try again.`,
      });
    }
  };

  const isPaidByCurrentUser = activity.PaidBy.$id === currentUser?.$id;
  const isCurrentUserInvolved =
    activity.splitMember?.some(
      (member: { $id: string }) => member.$id === currentUser?.$id
    ) || false;
  const splitCount = activity.splitMember?.length ?? 0;

  // Parse customSplits if it exists
  const customSplits = activity.customSplits ? JSON.parse(activity.customSplits) : null;

  let amountMessage = "";

  if (isPaidByCurrentUser && isCurrentUserInvolved) {
    if (customSplits && currentUser?.$id) {
      const userAmount = customSplits[currentUser.$id] || 0;
      const getback = parseFloat(activity.Amout) - userAmount;
      amountMessage = `You get back ₹${getback.toFixed(2)}`;
    } else {
      const individualAmount = parseFloat(activity.Amout) / splitCount;
      const getback = parseFloat(activity.Amout) - individualAmount;
      amountMessage = `You get back ₹${getback.toFixed(2)}`;
    }
  } else if (isPaidByCurrentUser && !isCurrentUserInvolved) {
    const individualAmount = parseFloat(activity.Amout);
    amountMessage = `You get back ₹${individualAmount.toFixed(2)}`;
  } else if (!isPaidByCurrentUser && isCurrentUserInvolved) {
    if (customSplits && currentUser?.$id) {
      const userAmount = customSplits[currentUser.$id] || 0;
      amountMessage = `You owe ₹${userAmount.toFixed(2)}`;
    } else {
      const individualAmount = parseFloat(activity.Amout) / splitCount;
      amountMessage = `You owe ₹${individualAmount.toFixed(2)}`;
    }
  } else {
    amountMessage = `Not involved`;
  }

  return (
    <div className="activity-card p-4 bg-gray-800 rounded-lg mb-4">
      <div className="flex flex-col space-y-3">
        {/* Header with Description and Amount */}
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <ActivityImage Desc={activity.Desc} Type={"activity"} />
            <p className="text-lg font-bold truncate">{activity.Desc}</p>
          </div>
          <span className="text-blue-500 text-lg font-bold ml-4 whitespace-nowrap">
            ₹{activity.Amout}
          </span>
        </div>

        {/* Date */}
        <DateDisplay dateTimeString={activity.Time} />

        {/* Split Information */}
        <div className="flex flex-col space-y-2">
          <div className="text-gray-300">
            Added by{" "}
            <span className={`font-semibold capitalize ${
              isPaidByCurrentUser ? "text-green-500" : "text-teal-400"
            }`}>
              "{activity.PaidBy.name}"
            </span>
          </div>
          
          <div className="flex flex-wrap gap-1">
            <span className="text-gray-300">Split between: </span>
            <div className="flex flex-wrap gap-1">
              {activity.splitMember?.map((member: any) => (
                <span key={member.$id} className="text-teal-400 font-medium">
                  {member.name}
                  {customSplits && (
                    <span className="text-gray-400">
                      {" "}(₹{customSplits[member.$id]?.toFixed(2) || "0.00"})
                    </span>
                  )}
                  {activity.splitMember.indexOf(member) !== activity.splitMember.length - 1 && ", "}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Amount Message and Delete Button */}
        <div className="flex justify-between items-center mt-2">
          <span className={`font-semibold ${
            isPaidByCurrentUser
              ? "text-green-500"
              : !isPaidByCurrentUser && isCurrentUserInvolved
                ? "text-red-500"
                : "text-indigo-700"
          }`}>
            {amountMessage}
          </span>
          <Button
            onClick={toggleModal}
            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg transition-colors"
            disabled={isLoadingExpense}>
            {isLoadingExpense ? (
              <div className="flex items-center gap-2">
                <Loader />
                <span>Deleting...</span>
              </div>
            ) : (
              "Delete"
            )}
          </Button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {modal && (
        <div className="modal">
          <div onClick={handleDelete} className="overlay"></div>
          <div className="modal-content">
            <h2 className="text-neutral-300 text-2xl font-bold mb-2">
              Do you want to delete this expense?
            </h2>
            <p className="text-neutral-400 font-semibold mb-2">
              If deleted, the expense will be permanently removed.
            </p>
            <div className="flex gap-2">
              <Button className="btn bg-red-600 hover:bg-red-700" onClick={toggleModal}>
                Cancel
              </Button>
              <Button className="btn bg-green-600 hover:bg-green-700" onClick={handleDelete}>
                Confirm
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActivityCard;
