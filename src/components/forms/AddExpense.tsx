import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Button,
  Input,
  toast,
} from "@/components/ui";
import { ExpenseValidation } from "@/lib/validation";
import { Loader } from "@/components/shared";
import { useCreateExpense, useGetGroupById } from "@/lib/react-query/queries";
import { INewExpense } from "@/types";
import { useEffect, useState } from "react";
import { useUserContext } from "@/context/AuthContext";

const AddExpense = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useUserContext();
  const { data: GroupData, isLoading: isGroupDataLoading } = useGetGroupById(
    id!
  );
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [isCustomSplit, setIsCustomSplit] = useState(false);
  const [customSplits, setCustomSplits] = useState<{ [key: string]: number }>({});
  const [totalAmount, setTotalAmount] = useState(0);
  const [splitPercentages, setSplitPercentages] = useState<{ [key: string]: number }>({});

  const form = useForm<INewExpense>({
    resolver: zodResolver(ExpenseValidation),
    defaultValues: {
      desc: "",
      paidBy: user.id,
      group: id,
      Time: new Date().toISOString(),
      splitMember: [],
      amount: "",
    },
  });

  const [isCheckboxError, setIsCheckboxError] = useState(false);

  const handleMemberCheckboxChange = (memberId: string) => {
    setSelectedMembers((prevMembers) => {
      const newMembers = prevMembers.includes(memberId)
        ? prevMembers.filter((id) => id !== memberId)
        : [...prevMembers, memberId];
      
      // Initialize custom split for new member
      if (newMembers.includes(memberId)) {
        const equalPercentage = 100 / newMembers.length;
        const newPercentages: { [key: string]: number } = {};
        newMembers.forEach(member => {
          newPercentages[member] = equalPercentage;
        });
        setSplitPercentages(newPercentages);
        
        // Update custom splits based on percentages
        const newSplits: { [key: string]: number } = {};
        newMembers.forEach(member => {
          newSplits[member] = (totalAmount * newPercentages[member]) / 100;
        });
        setCustomSplits(newSplits);
      }
      
      return newMembers;
    });
    setIsCheckboxError(false);
  };

  useEffect(() => {
    form.setValue("splitMember", selectedMembers);
  }, [selectedMembers]);

  const [selectedPaidBy, setSelectedPaidBy] = useState<string>(user.id);

  const handlePaidByChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedPaidBy(event.target.value);
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const amount = parseFloat(e.target.value) || 0;
    setTotalAmount(amount);
    
    // Update custom splits based on current percentages
    const newSplits: { [key: string]: number } = {};
    selectedMembers.forEach(memberId => {
      newSplits[memberId] = (amount * splitPercentages[memberId]) / 100;
    });
    setCustomSplits(newSplits);
  };

  const handlePercentageChange = (memberId: string, percentage: number) => {
    setSplitPercentages(prev => {
      const newPercentages = { ...prev };
      const oldPercentage = newPercentages[memberId] || 0;
      const difference = percentage - oldPercentage;
      
      // Calculate remaining members and their current total
      const otherMembers = selectedMembers.filter(id => id !== memberId);
      const otherMembersTotal = otherMembers.reduce((sum, id) => sum + (newPercentages[id] || 0), 0);
      
      // Distribute the difference proportionally among other members
      if (otherMembers.length > 0) {
        otherMembers.forEach(member => {
          const memberPercentage = newPercentages[member] || 0;
          const proportion = memberPercentage / otherMembersTotal;
          newPercentages[member] = Math.max(0, memberPercentage - (difference * proportion));
        });
      }
      
      // Set the new percentage for the changed member
      newPercentages[memberId] = percentage;
      
      // Update custom splits based on new percentages
      const newSplits: { [key: string]: number } = {};
      selectedMembers.forEach(member => {
        newSplits[member] = (totalAmount * newPercentages[member]) / 100;
      });
      setCustomSplits(newSplits);
      
      return newPercentages;
    });
  };

  const { mutateAsync: createExpense, isLoading: isLoadingCreate } =
    useCreateExpense();

  const handleSubmit = async (value: INewExpense) => {
    if (
      selectedMembers.length === 0 ||
      (selectedMembers.length === 1 &&
        selectedMembers[0] === selectedPaidBy &&
        selectedPaidBy === selectedMembers[0])
    ) {
      setIsCheckboxError(true);
      return;
    }

    if (selectedPaidBy === null || selectedMembers === null) {
      toast({
        title: `Expense creation failed. Please try again.`,
      });
      return;
    }

    // Validate custom splits if enabled
    if (isCustomSplit) {
      const totalPercentage = Object.values(splitPercentages).reduce((sum, val) => sum + val, 0);
      if (Math.abs(totalPercentage - 100) > 0.01) {
        toast({
          title: `Percentages must add up to 100%.`,
        });
        return;
      }
    }

    const newExpense = await createExpense({
      ...value,
      group: id!,
      paidBy: selectedPaidBy,
      Time: new Date().toISOString(),
      splitMember: selectedMembers,
      customSplits: isCustomSplit ? customSplits : undefined,
    });

    if (!newExpense) {
      toast({
        title: `Expense creation failed. Please try again.`,
      });
    } else {
      toast({
        title: "Expense Added Successfully.",
        description: "Your expense has been added to the group.",
      });
      navigate(`/groups/${id}`);
    }
  };

  const renderEvenSplitView = () => (
    <div className="space-y-4">
      <div className="flex gap-4">
        <FormField
          control={form.control}
          name="paidBy"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormLabel className="shad-form_label mr-2">
                Paid By
              </FormLabel>
              <FormControl>
                <select
                  className="shad-input rounded w-full"
                  {...field}
                  value={selectedPaidBy}
                  onChange={handlePaidByChange}>
                  {GroupData?.Members?.map(
                    (member: { $id: string; name: string }) => (
                      <option key={member.$id} value={member.$id}>
                        {member.name}
                      </option>
                    )
                  )}
                </select>
              </FormControl>
              <FormMessage className="shad-form_message" />
            </FormItem>
          )}
        />
      </div>
      <div>
        <div className="flex items-center justify-between mb-4">
          <span className="shad-form_label text-lg">Split Between</span>
          <div className="flex items-center gap-2">
            <span className="text-gray-400">Total Amount:</span>
            <span className="text-green-400 font-semibold text-lg">
              ₹{totalAmount.toFixed(2)}
            </span>
          </div>
        </div>
        <div
          style={{ maxHeight: "300px", overflowY: "auto" }}
          className="custom-scrollbar mt-2 space-y-2">
          {GroupData?.Members?.map((member: any) => (
            <div key={member.$id}>
              <div className={`p-4 rounded-lg transition-all duration-200 ${
                selectedMembers.includes(member.$id) 
                  ? "bg-gray-700 hover:bg-gray-600" 
                  : "bg-gray-800 hover:bg-gray-700"
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <input
                      className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      type="checkbox"
                      id={member.$id}
                      value={member.$id}
                      checked={selectedMembers.includes(member.$id)}
                      onChange={() => handleMemberCheckboxChange(member.$id)}
                    />
                    <label
                      className="ml-3 text-white font-medium cursor-pointer"
                      htmlFor={member.$id}>
                      {member.name}
                    </label>
                  </div>
                  {selectedMembers.includes(member.$id) && (
                    <span className="text-green-400 font-medium">
                      ₹{((totalAmount / selectedMembers.length) || 0).toFixed(2)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {isCheckboxError && (
          <span className="text-red-500 text-sm mt-2 block">
            Please select at least one member other than you.
          </span>
        )}
      </div>
    </div>
  );

  const renderCustomSplitView = () => (
    <div className="space-y-4">
      <div className="flex gap-4">
        <FormField
          control={form.control}
          name="paidBy"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormLabel className="shad-form_label mr-2">
                Paid By
              </FormLabel>
              <FormControl>
                <select
                  className="shad-input rounded w-full"
                  {...field}
                  value={selectedPaidBy}
                  onChange={handlePaidByChange}>
                  {GroupData?.Members?.map(
                    (member: { $id: string; name: string }) => (
                      <option key={member.$id} value={member.$id}>
                        {member.name}
                      </option>
                    )
                  )}
                </select>
              </FormControl>
              <FormMessage className="shad-form_message" />
            </FormItem>
          )}
        />
      </div>
      <div>
        <div className="flex items-center justify-between mb-4">
          <span className="shad-form_label text-lg">Custom Split</span>
          <div className="flex items-center gap-2">
            <span className="text-gray-400">Total Amount:</span>
            <span className="text-green-400 font-semibold text-lg">
              ₹{totalAmount.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Member Selection Section */}
        <div className="mb-6">
          <h3 className="text-white font-medium mb-3">Select Members to Split With:</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {GroupData?.Members?.map((member: any) => (
              <div key={member.$id}>
                <div className={`p-3 rounded-lg transition-all duration-200 ${
                  selectedMembers.includes(member.$id) 
                    ? "bg-gray-700 hover:bg-gray-600" 
                    : "bg-gray-800 hover:bg-gray-700"
                }`}>
                  <div className="flex items-center">
                    <input
                      className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      type="checkbox"
                      id={member.$id}
                      value={member.$id}
                      checked={selectedMembers.includes(member.$id)}
                      onChange={() => handleMemberCheckboxChange(member.$id)}
                    />
                    <label
                      className="ml-3 text-white font-medium cursor-pointer"
                      htmlFor={member.$id}>
                      {member.name}
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Percentage Sliders Section */}
        {selectedMembers.length > 0 && (
          <div className="mt-6">
            <h3 className="text-white font-medium mb-3">Adjust Split Percentages:</h3>
            <div className="space-y-4">
              {selectedMembers.map((memberId) => {
                const member = GroupData?.Members?.find((m: any) => m.$id === memberId);
                return (
                  <div key={memberId} className="p-4 bg-gray-700 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-white font-medium">{member?.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-white font-medium">
                          {splitPercentages[memberId]?.toFixed(0) || 0}%
                        </span>
                        <span className="text-gray-400">|</span>
                        <span className="text-green-400 font-medium">
                          ₹{customSplits[memberId]?.toFixed(2) || "0.00"}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={splitPercentages[memberId] || 0}
                        onChange={(e) => handlePercentageChange(memberId, parseFloat(e.target.value))}
                        className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-500"
                      />
                      <div className="h-1 bg-gray-600 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-blue-500 transition-all duration-200"
                          style={{ width: `${splitPercentages[memberId] || 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {isCheckboxError && (
          <span className="text-red-500 text-sm mt-2 block">
            Please select at least one member other than you.
          </span>
        )}

        <div className="mt-4 p-4 bg-gray-700 rounded-lg">
          <div className="flex justify-between items-center">
            <span className="text-white font-medium">Total Percentage:</span>
            <div className="flex items-center gap-2">
              <span className={`font-medium text-lg ${
                Math.abs(Object.values(splitPercentages).reduce((sum, val) => sum + val, 0) - 100) > 0.01 
                  ? 'text-red-500' 
                  : 'text-green-400'
              }`}>
                {Object.values(splitPercentages).reduce((sum, val) => sum + val, 0).toFixed(0)}%
              </span>
              {Math.abs(Object.values(splitPercentages).reduce((sum, val) => sum + val, 0) - 100) > 0.01 && (
                <span className="text-red-500 text-sm">
                  (Must equal 100%)
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <Form {...form}>
      <div className="common-container">
        <div className="user-container">
          <div className="container p-5 flex flex-col">
            {isGroupDataLoading ? (
              <Loader />
            ) : GroupData?.length === 0 ? (
              <span className="text-white font-bold mb-2">
                You are not part of any groups.
              </span>
            ) : (
              <>
                <h2 className="text-lg font-bold mb-2 text-white">
                  Add Expense in "{GroupData?.groupName}"
                </h2>
                <form
                  onSubmit={form.handleSubmit(handleSubmit)}
                  className="flex flex-col gap-5 w-full max-w-5xl text-gray-300">
                  {/* Description Field */}
                  <FormField
                    control={form.control}
                    name="desc"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="shad-form_label">
                          Description
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            className="shad-input"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage className="shad-form_message" />
                      </FormItem>
                    )}
                  />

                  {/* Amount Field */}
                  <FormField
                    control={form.control}
                    name="amount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="shad-form_label">
                          Amount
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            className="shad-input"
                            {...field}
                            onChange={(e) => {
                              field.onChange(e);
                              handleAmountChange(e);
                            }}
                          />
                        </FormControl>
                        <FormMessage className="shad-form_message" />
                      </FormItem>
                    )}
                  />

                  <div className="flex items-center gap-4 p-4 bg-gray-700 rounded-lg">
                    <FormLabel className="shad-form_label text-lg">Split Type:</FormLabel>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={`px-6 py-2 rounded-lg transition-colors ${
                          !isCustomSplit 
                            ? "bg-blue-500 text-white" 
                            : "bg-gray-600 text-gray-300 hover:bg-gray-500"
                        }`}
                        onClick={() => setIsCustomSplit(false)}>
                        Even Split
                      </button>
                      <button
                        type="button"
                        className={`px-6 py-2 rounded-lg transition-colors ${
                          isCustomSplit 
                            ? "bg-blue-500 text-white" 
                            : "bg-gray-600 text-gray-300 hover:bg-gray-500"
                        }`}
                        onClick={() => setIsCustomSplit(true)}>
                        Custom Split
                      </button>
                    </div>
                  </div>

                  {/* Split View */}
                  <div className="flex-1">
                    {isCustomSplit ? renderCustomSplitView() : renderEvenSplitView()}
                  </div>

                  <div className="flex gap-4 items-center justify-end mt-6">
                    <Button
                      type="button"
                      className="shad-button_dark_4"
                      onClick={() => navigate(-1)}>
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      style={{ backgroundColor: "#1CC29F" }}
                      className="whitespace-nowrap"
                      disabled={isLoadingCreate}>
                      {isLoadingCreate && <Loader />}
                      Add Expense
                    </Button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </Form>
  );
};

export default AddExpense;
