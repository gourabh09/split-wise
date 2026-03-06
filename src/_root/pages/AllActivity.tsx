import { Models } from "appwrite";
import { Loader } from "@/components/shared";
import ActivityCard from "@/components/shared/ActivityCard";
import SimplifyCard from "@/components/shared/SimplifyCard";
import { SetStateAction, useState } from "react";
import Scrollicon from "@/components/ui/Scrollicon";
import { useUserContext } from "@/context/AuthContext";
import { useGetGroupsActivityById } from "@/lib/react-query/queries";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { format } from "date-fns";

interface SplitMember {
  $id: string;
  name: string;
}

const AllActivity = () => {
  const { user } = useUserContext();
  const [scrollTop, setScrollTop] = useState<number>(0);
  const group: any = user.group;

  const {
    data: GroupsData,
    isLoading: isGroupsDataLoading,
    isError: isGroupsError,
  } = useGetGroupsActivityById(group);

  const userId = user?.id ?? "";

  const handleScroll = (event: {
    currentTarget: { scrollTop: SetStateAction<number> };
  }) => {
    setScrollTop(event.currentTarget.scrollTop);
  };

  const handleExportPDF = async () => {
    if (!GroupsData || GroupsData.length === 0) {
      console.log("No activity data to export.");
      return;
    }

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "a4",
    });
    const margin = 20;

    // Calculate financial summaries
    let totalOwed = 0;
    let totalToReceive = 0;

    GroupsData.forEach((activity: Models.Document) => {
      const customSplits = activity.customSplits ? JSON.parse(activity.customSplits) : null;
      const amount = parseFloat(activity.Amout);
      const isPaidByCurrentUser = activity.PaidBy.$id === user?.id;
      const isCurrentUserInvolved = activity.splitMember?.some((member: SplitMember) => member.$id === user?.id) || false;
      const splitCount = activity.splitMember?.length ?? 0;

      if (isPaidByCurrentUser) {
        if (customSplits) {
          const userAmount = customSplits[userId] || 0;
          totalToReceive += amount - userAmount;
        } else if (isCurrentUserInvolved) {
          const individualAmount = amount / splitCount;
          totalToReceive += amount - individualAmount;
        } else {
          totalToReceive += amount; // Current user paid but not involved in split
        }
      } else if (isCurrentUserInvolved) {
        if (customSplits) {
          const userAmount = customSplits[userId] || 0;
          totalOwed += userAmount;
        } else {
          const individualAmount = amount / splitCount;
          totalOwed += individualAmount;
        }
      }
    });

    const totalBalance = totalToReceive - totalOwed;
    const currentDateTime = format(new Date(), "MMM dd, yyyy, h:mm a");

    // --- Transaction Summary Section ---
    let transactionSummaryContent = '';
    GroupsData.forEach((activity: Models.Document, index: number) => {
      const customSplits = activity.customSplits ? JSON.parse(activity.customSplits) : null;
      const amount = parseFloat(activity.Amout);
      const paidBy = activity.PaidBy.name;
      const description = activity.Desc;
      const date = format(new Date(activity.Time), "MMM dd, yyyy, h:mm a");

      let splitDetails = ``;
      activity.splitMember?.forEach((member: SplitMember) => {
        const memberAmount = customSplits && customSplits[member.$id] ? customSplits[member.$id] : (amount / (activity.splitMember?.length ?? 1));
        const isCurrentUser = member.$id === user?.id;
        const oweStatus = isCurrentUser && (memberAmount > 0 && activity.PaidBy.$id !== user?.id) ? ' (❗ You owe)' : '';
        splitDetails += `<li style="margin-left: 10px; font-size: 10px;">${member.name}: ₹${memberAmount.toFixed(2)}${oweStatus}</li>`;
      });

      let statusMessage = '';
      const isPaidByCurrentUser = activity.PaidBy.$id === user?.id;
      const isCurrentUserInvolved = activity.splitMember?.some((member: SplitMember) => member.$id === user?.id) || false;

      if (isPaidByCurrentUser && isCurrentUserInvolved) {
        const userAmount = customSplits
          ? customSplits[userId] || 0
          : amount / (activity.splitMember?.length ?? 1);
        const getback = amount - userAmount;
        statusMessage = `✅ You get back ₹${getback.toFixed(2)}`;
      } else if (isPaidByCurrentUser && !isCurrentUserInvolved) {
        statusMessage = `✅ You get back ₹${amount.toFixed(2)}`;
      } else if (!isPaidByCurrentUser && isCurrentUserInvolved) {
        const userAmount = customSplits
          ? customSplits[userId] || 0
          : amount / (activity.splitMember?.length ?? 1);
        statusMessage = `💸 You owe ₹${userAmount.toFixed(2)}`;
      } else {
        statusMessage = `➖ Not involved`;
      }

      transactionSummaryContent += `
        <div style="margin-bottom: 10px; padding: 10px; border: 1px solid #eee; border-radius: 5px;">
          <h3 style="margin-top: 0; margin-bottom: 5px; color: #3f51b5; font-size: 12px;">${index + 1}️⃣ ${description}</h3>
          <p style="margin-bottom: 2px; font-size: 10px;"><strong>Amount:</strong> ₹${amount.toFixed(2)}</p>
          <p style="margin-bottom: 2px; font-size: 10px;"><strong>Added By:</strong> ${paidBy}</p>
          <p style="margin-bottom: 2px; font-size: 10px;"><strong>Date:</strong> ${date}</p>
          <p style="margin-bottom: 2px; font-size: 10px;"><strong>Split Details:</strong></p>
          <ul style="list-style: none; padding: 0; margin: 0;">${splitDetails}</ul>
          <p style="margin-top: 5px; font-size: 10px;"><strong>Status:</strong> ${statusMessage}</p>
        </div>
      `;
    });

    // --- Final Summary Table Content ---
    let tableRowsHtml = '';
    const expenseIndex: {[key: string]: number} = {};

    GroupsData.forEach((activity: Models.Document) => {
      const description = activity.Desc;
      const count = (expenseIndex[description] || 0) + 1;
      expenseIndex[description] = count;
      const displayDescription = count > 1 ? `${description} (${count})` : description;

      const paidBy = activity.PaidBy.name;
      const totalAmount = parseFloat(activity.Amout).toFixed(2);

      let yourShare = 0;
      let status = '';

      const customSplits = activity.customSplits ? JSON.parse(activity.customSplits) : null;
      const amount = parseFloat(activity.Amout);
      const isPaidByCurrentUser = activity.PaidBy.$id === user?.id;
      const isCurrentUserInvolved = activity.splitMember?.some((member: SplitMember) => member.$id === user?.id) || false;

      if (isPaidByCurrentUser && isCurrentUserInvolved) {
        const userAmount = customSplits
          ? customSplits[userId] || 0
          : amount / (activity.splitMember?.length ?? 1);
        yourShare = -(amount - userAmount);
        status = "You get back";
      } else if (isPaidByCurrentUser && !isCurrentUserInvolved) {
        yourShare = -amount;
        status = "You get back";
      } else if (!isPaidByCurrentUser && isCurrentUserInvolved) {
        const userAmount = customSplits
          ? customSplits[userId] || 0
          : amount / (activity.splitMember?.length ?? 1);
        yourShare = userAmount;
        status = "You owe";
      } else {
        yourShare = 0;
        status = "Not involved";
      }

      tableRowsHtml += `
        <tr>
          <td style="border: 1px solid #ddd; padding: 6px; font-size: 9px;">${displayDescription}</td>
          <td style="border: 1px solid #ddd; padding: 6px; font-size: 9px;">${paidBy}</td>
          <td style="border: 1px solid #ddd; padding: 6px; font-size: 9px;">₹${totalAmount}</td>
          <td style="border: 1px solid #ddd; padding: 6px; font-size: 9px;">₹${yourShare.toFixed(2)}</td>
          <td style="border: 1px solid #ddd; padding: 6px; font-size: 9px;">${status}</td>
        </tr>
      `;
    });

    const fullReportHtml = `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #000; background-color: #fff; width: 750pt;">
        <h1 style="text-align: center; color: #2e7d32; margin-bottom: 20px;">Splitwise Expense Summary Report</h1>

        <h2 style="color: #424242; border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-bottom: 15px;">🧾 Overview</h2>
        <p style="margin-bottom: 5px; font-size: 11px;"><strong>Total Balance:</strong> ₹${totalBalance.toFixed(2)}</p>
        <p style="margin-bottom: 5px; font-size: 11px;"><strong>Total Owed:</strong> ₹${totalOwed.toFixed(2)}</p>
        <p style="margin-bottom: 5px; font-size: 11px;"><strong>Total To Receive:</strong> ₹${totalToReceive.toFixed(2)}</p>
        <p style="margin-bottom: 20px; font-size: 11px;"><strong>Report Generated On:</strong> ${currentDateTime}</p>

        <h2 style="color: #424242; border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-bottom: 15px;">🔍 Transaction Summary</h2>
        ${transactionSummaryContent}

        <h2 style="color: #424242; border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-bottom: 15px;">📊 Final Summary Table</h2>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <thead>
            <tr style="background-color: #f2f2f2;">
              <th style="border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 10px;">Expense</th>
              <th style="border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 10px;">Added By</th>
              <th style="border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 10px;">Total ₹</th>
              <th style="border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 10px;">Your Share</th>
              <th style="border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 10px;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>

        <h2 style="color: #424242; border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-bottom: 15px;">🏁 Net Summary</h2>
        <p style="margin-bottom: 5px; font-size: 11px;">💸 <strong>Total You Owe:</strong> ₹${totalOwed.toFixed(2)}</p>
        <p style="margin-bottom: 5px; font-size: 11px;">✅ <strong>Total You Get Back:</strong> ₹${totalToReceive.toFixed(2)}</p>
        <p style="margin-bottom: 20px; font-size: 11px;">🧮 <strong>Net Balance:</strong> ${totalBalance >= 0 ? '+ ' : ''}₹${totalBalance.toFixed(2)}</p>

        <div style="text-align: center; font-size: 9px; color: #555; border-top: 1px solid #eee; padding-top: 15px; margin-top: 30px;">
          <p>This report summarizes shared expenses and balances among friends. Please settle dues promptly. For any clarifications, contact the transaction initiator.</p>
        </div>
      </div>
    `;

    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = fullReportHtml;
    tempDiv.style.position = "absolute";
    tempDiv.style.left = "-9999px";
    tempDiv.style.top = "-9999px";
    document.body.appendChild(tempDiv);

    const canvas = await html2canvas(tempDiv, {
      useCORS: true,
      logging: true,
      background: "#ffffff",
    });
    document.body.removeChild(tempDiv);

    const imgData = canvas.toDataURL("image/png");
    const imgWidth = pdf.internal.pageSize.getWidth();
    const imgHeight = canvas.height * (imgWidth / canvas.width);

    // Check if content fits on one page
    if (imgHeight > pdf.internal.pageSize.getHeight() - (2 * margin)) {
        // If not, scale down to fit. This might make text very small if too much content.
        // A more advanced solution would involve breaking content across pages more intelligently.
        pdf.addImage(imgData, "PNG", margin, margin, imgWidth - (2 * margin), (pdf.internal.pageSize.getHeight() - (2 * margin)));
    } else {
        pdf.addImage(imgData, "PNG", margin, margin, imgWidth - (2 * margin), imgHeight);
    }

    pdf.save("Splitwise_Expense_Summary_Report.pdf");
  };

  if (isGroupsError) {
    return (
      <div className="flex flex-1">
        <div className="home-container">
          <span className="body-medium text-dark-1">
            Something bad happened
          </span>
        </div>
        <div className="home-creators">
          <span className="body-medium text-light-1">
            Something bad happened
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="common-container ">
      <div className="user-container">
        <div className="container p-3">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-white text-2xl font-bold">Activity</h2>
            <button
              onClick={handleExportPDF}
              className="bg-teal-500 hover:bg-teal-600 text-white px-4 py-2 rounded-md transition-colors duration-200"
            >
              Export PDF
            </button>
          </div>
          {isGroupsDataLoading ? (
            <Loader />
          ) : GroupsData.length == 0 && !isGroupsDataLoading ? (
            <span className="text-white font-bold mb-2">
              No Activity in Groups
            </span>
          ) : (
            <>
              <div>
                <SimplifyCard activities={GroupsData} userId={user?.id} />
                <div
                  onScroll={handleScroll}
                  style={{ maxHeight: "440px", overflowY: "auto" }}
                  className="custom-scrollbar">
                  <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {GroupsData.sort(
                      (a, b) =>
                        new Date(b.Time).getTime() - new Date(a.Time).getTime()
                    ).map((activity: Models.Document) => (
                      <li
                        key={activity.$id}
                        className="bg-slate-800 p-4 shadow-md rounded-md text white">
                        <ActivityCard activity={activity} />
                      </li>
                    ))}
                    {scrollTop < 50 && <Scrollicon />}
                  </ul>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AllActivity;
